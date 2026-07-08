// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

/**
 * @title NGORequestManager
 * @notice Manages NGO identity registration via SSI (Self-Sovereign Identity)
 *         and acts as the identity gate for the ReliefChain DAO. One DID maps
 *         to exactly one wallet (1-person-1-vote). Provides ERC-5805 compatible
 *         checkpoint history for GovernorVotes integration.
 * @dev Uses EIP-712 typed signatures for oracle attestations.
 *      UUPS upgradeable, gated by TimelockController.
 *      Checkpoint system enables snapshot-based quorum calculation.
 */

import "@openzeppelin/contracts/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/cryptography/EIP712Upgradeable.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/governance/utils/IVotes.sol";

contract NGORequestManager is Initializable, UUPSUpgradeable, EIP712Upgradeable, IVotes {
    using ECDSA for bytes32;

    bytes32 public constant REGISTER_TYPEHASH = keccak256(
        "Register(bytes32 didHash,address wallet,uint256 nonce,uint256 expiry)"
    );

    /// @notice SSI oracle multi-sig (2-of-3 threshold signer)
    address public ssiOracle;

    /// @notice TimelockController address
    address public governance;

    /// @notice DID hash to wallet binding (permanent until revoked)
    mapping(bytes32 => address) public didToAddress;

    /// @notice Wallet to verification status
    mapping(address => bool) public isVerified;

    /// @notice Reverse lookup: wallet to bound DID hash
    mapping(address => bytes32) public addressToDid;

    /// @notice Consumed nonces for replay prevention (keyed by keccak(didHash, nonce))
    mapping(bytes32 => bool) public consumedNonces;

    /// @notice Total number of currently verified identities
    uint256 public totalVerified;

    /// @dev Per-address vote checkpoints for ERC-5805 compatibility
    mapping(address => Checkpoint[]) private _checkpoints;

    /// @dev Total supply checkpoints for ERC-5805 compatibility
    Checkpoint[] private _totalCheckpoints;

    struct Checkpoint {
        uint48  fromBlock;
        uint208 value;
    }

    /// @dev Reserved storage gap for future upgrades
    uint256[40] private __gap;

    event IdentityRegistered(bytes32 indexed didHash, address indexed wallet);
    event IdentityRevoked(bytes32 indexed didHash, address indexed wallet);
    event OracleUpdated(address indexed oldOracle, address indexed newOracle);

    error DIDAlreadyBound();
    error WalletAlreadyVerified();
    error InvalidSignature();
    error SignatureExpired();
    error NonceAlreadyUsed();
    error OnlyGovernance();
    error OnlyRevoker();
    error NotVerified();
    error ZeroAddress();

    modifier onlyGovernance() {
        if (msg.sender != governance) revert OnlyGovernance();
        _;
    }

    modifier onlyRevoker() {
        if (msg.sender != ssiOracle && msg.sender != governance)
            revert OnlyRevoker();
        _;
    }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /// @param _ssiOracle   Oracle multi-sig address for signing attestations
    /// @param _governance   TimelockController address
    function initialize(
        address _ssiOracle,
        address _governance
    ) external initializer {
        if (_ssiOracle == address(0) || _governance == address(0))
            revert ZeroAddress();

        __EIP712_init("ReliefChain.IdentityGate", "1");
        ssiOracle = _ssiOracle;
        governance = _governance;
    }

    /// @notice Register a DID-to-wallet binding with oracle attestation.
    /// @dev Validates EIP-712 signature, nonce, and expiry before binding.
    ///      Each DID maps to exactly one wallet. Each wallet to one DID.
    /// @param didHash          keccak256 of the DID string.
    /// @param wallet           Address to bind.
    /// @param oracleSignature  EIP-712 signature from the SSI oracle.
    /// @param nonce            Unique nonce to prevent replay.
    /// @param expiry           Timestamp after which the signature is invalid.
    function register(
        bytes32 didHash,
        address wallet,
        bytes calldata oracleSignature,
        uint256 nonce,
        uint256 expiry
    ) external {
        if (wallet == address(0)) revert ZeroAddress();

        bytes32 nonceKey = keccak256(abi.encodePacked(didHash, nonce));
        if (consumedNonces[nonceKey]) revert NonceAlreadyUsed();
        if (block.timestamp > expiry) revert SignatureExpired();

        if (didToAddress[didHash] != address(0)) revert DIDAlreadyBound();
        if (isVerified[wallet]) revert WalletAlreadyVerified();

        bytes32 structHash = keccak256(
            abi.encode(REGISTER_TYPEHASH, didHash, wallet, nonce, expiry)
        );
        bytes32 digest = _hashTypedDataV4(structHash);
        address recovered = ECDSA.recover(digest, oracleSignature);
        if (recovered != ssiOracle) revert InvalidSignature();

        consumedNonces[nonceKey] = true;
        didToAddress[didHash] = wallet;
        addressToDid[wallet] = didHash;
        isVerified[wallet] = true;
        totalVerified++;

        _writeCheckpoint(_checkpoints[wallet], 1);
        _writeCheckpoint(_totalCheckpoints, uint208(totalVerified));

        emit IdentityRegistered(didHash, wallet);
    }

    /// @notice Revoke a verified identity. Callable by oracle or DAO governance.
    /// @dev didToAddress mapping is NOT cleared to prevent re-registration
    ///      of the same DID to a different wallet.
    /// @param wallet Address to revoke.
    function revoke(address wallet) external onlyRevoker {
        if (!isVerified[wallet]) revert NotVerified();

        bytes32 didHash = addressToDid[wallet];
        isVerified[wallet] = false;
        totalVerified--;

        _writeCheckpoint(_checkpoints[wallet], 0);
        _writeCheckpoint(_totalCheckpoints, uint208(totalVerified));

        emit IdentityRevoked(didHash, wallet);
    }

    /// @notice Update the SSI oracle address. Only callable via governance.
    function updateOracle(address newOracle) external onlyGovernance {
        if (newOracle == address(0)) revert ZeroAddress();
        emit OracleUpdated(ssiOracle, newOracle);
        ssiOracle = newOracle;
    }

    /// @notice Returns 1 if account is verified, 0 otherwise.
    function getVotes(address account) external view override returns (uint256) {
        return isVerified[account] ? 1 : 0;
    }

    /// @notice Returns past vote weight at a given block number.
    function getPastVotes(address account, uint256 timepoint)
        external
        view
        override
        returns (uint256)
    {
        return _checkpointLookup(_checkpoints[account], timepoint);
    }

    /// @notice Returns total verified identity count at a given block number.
    function getPastTotalSupply(uint256 timepoint)
        external
        view
        override
        returns (uint256)
    {
        return _checkpointLookup(_totalCheckpoints, timepoint);
    }

    /// @notice Delegation is a no-op. Each verified address votes for itself.
    function delegates(address account) external pure override returns (address) {
        return account;
    }

    /// @notice No-op: 1-person-1-vote model, no delegation.
    function delegate(address) external pure override {}

    /// @notice No-op: 1-person-1-vote model, no delegation.
    function delegateBySig(
        address, uint256, uint256, uint8, bytes32, bytes32
    ) external pure override {}

    function _writeCheckpoint(
        Checkpoint[] storage ckpts,
        uint208 value
    ) private {
        uint256 len = ckpts.length;
        if (len > 0 && ckpts[len - 1].fromBlock == uint48(block.number)) {
            ckpts[len - 1].value = value;
        } else {
            ckpts.push(Checkpoint({
                fromBlock: uint48(block.number),
                value: value
            }));
        }
    }

    /// @dev Binary search for the checkpoint value at or before `timepoint`.
    function _checkpointLookup(
        Checkpoint[] storage ckpts,
        uint256 timepoint
    ) private view returns (uint256) {
        uint256 len = ckpts.length;
        if (len == 0) return 0;

        if (ckpts[len - 1].fromBlock <= timepoint) {
            return ckpts[len - 1].value;
        }
        if (ckpts[0].fromBlock > timepoint) return 0;

        uint256 low = 0;
        uint256 high = len - 1;
        while (low < high) {
            uint256 mid = (low + high + 1) / 2;
            if (ckpts[mid].fromBlock <= timepoint) {
                low = mid;
            } else {
                high = mid - 1;
            }
        }
        return ckpts[low].value;
    }

    function _authorizeUpgrade(address) internal override onlyGovernance {}
}
