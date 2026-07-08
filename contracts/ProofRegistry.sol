// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

/**
 * @title ProofRegistry
 * @notice Immutable on-chain registry mapping governance proposal IDs to IPFS
 *         proof bundles (CID + content hash). Once anchored, a proof cannot be
 *         modified or replaced. Only SSI-verified NGOs may submit proofs.
 * @dev Proof anchoring is a prerequisite for fund release (dual-gate invariant).
 *      UUPS upgradeable, gated by TimelockController.
 *      Storage-packed ProofBundle: contentHash (slot 1), timestamp+submitter (slot 2).
 */

import "@openzeppelin/contracts/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts/proxy/utils/UUPSUpgradeable.sol";
import "./interfaces/IIdentityGate.sol";
import "./interfaces/IProofRegistry.sol";

contract ProofRegistry is Initializable, UUPSUpgradeable, IProofRegistry {

    /// @notice Identity gate for verifying submitter SSI status
    IIdentityGate public identityGate;

    /// @notice TimelockController address
    address public governance;

    /// @notice proposalId => ProofBundle (one-time write, immutable once anchored)
    mapping(uint256 => ProofBundle) internal _proofs;

    /// @dev Reserved storage gap for future upgrades
    uint256[47] private __gap;

    event ProofAnchored(
        uint256 indexed proposalId,
        string  cid,
        bytes32 contentHash,
        address indexed submitter
    );

    error AlreadyAnchored();
    error SubmitterNotVerified();
    error EmptyCID();
    error ZeroHash();
    error OnlyGovernance();
    error ZeroAddress();

    modifier onlyGovernance() {
        if (msg.sender != governance) revert OnlyGovernance();
        _;
    }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /// @param _identityGate NGORequestManager (identity gate) address
    /// @param _governance   TimelockController address
    function initialize(
        address _identityGate,
        address _governance
    ) external initializer {
        if (_identityGate == address(0) || _governance == address(0))
            revert ZeroAddress();

        identityGate = IIdentityGate(_identityGate);
        governance = _governance;
    }

    /// @notice Anchor a proof bundle for a proposal. One-time, immutable write.
    /// @dev Only SSI-verified addresses (NGOs) can submit proofs.
    ///      Reverts if proof already exists for the given proposalId.
    /// @param proposalId Governor proposal ID.
    /// @param cid        IPFS CIDv1 of the proof bundle.
    /// @param _contentHash keccak256 of the raw proof bundle bytes.
    function anchorProof(
        uint256 proposalId,
        string calldata cid,
        bytes32 _contentHash
    ) external override {
        if (!identityGate.isVerified(msg.sender))
            revert SubmitterNotVerified();
        if (_proofs[proposalId].timestamp != 0) revert AlreadyAnchored();
        if (bytes(cid).length == 0) revert EmptyCID();
        if (_contentHash == bytes32(0)) revert ZeroHash();

        _proofs[proposalId] = ProofBundle({
            contentHash: _contentHash,
            timestamp: uint48(block.timestamp),
            submitter: msg.sender,
            ipfsCid: cid
        });

        emit ProofAnchored(proposalId, cid, _contentHash, msg.sender);
    }

    /// @notice Check if a proof has been anchored for a proposal.
    function isAnchored(uint256 proposalId) external view override returns (bool) {
        return _proofs[proposalId].timestamp != 0;
    }

    /// @notice Return the full proof bundle for a proposal.
    function getProof(uint256 proposalId)
        external
        view
        override
        returns (ProofBundle memory)
    {
        return _proofs[proposalId];
    }

    /// @notice Return the stored content hash for a proposal.
    function contentHash(uint256 proposalId)
        external
        view
        override
        returns (bytes32)
    {
        return _proofs[proposalId].contentHash;
    }

    function _authorizeUpgrade(address) internal override onlyGovernance {}
}
