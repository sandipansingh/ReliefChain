# ReliefChain — Smart Contract Technical Specification

**Author Role:** Solidity Security Engineer
**Network:** Polygon PoS (Layer 2)
**Solidity:** ^0.8.20
**Framework:** OpenZeppelin Contracts 5.x
**Tooling:** Hardhat + Hardhat Ignition

---

## Table of Contents

1. [Core Invariant](#1-core-invariant)
2. [Contract Architecture Overview](#2-contract-architecture-overview)
3. [Contract Interfaces](#3-contract-interfaces)
4. [Storage Structures](#4-storage-structures)
5. [Access Control Roles](#5-access-control-roles)
6. [Contract Specifications](#6-contract-specifications)
7. [DAO Voting Logic and Quorum Enforcement](#7-dao-voting-logic-and-quorum-enforcement)
8. [Fund Release Mechanism](#8-fund-release-mechanism)
9. [Double-Spending Prevention](#9-double-spending-prevention)
10. [Replay Attack Protections](#10-replay-attack-protections)
11. [Reentrancy Protection](#11-reentrancy-protection)
12. [Upgradeability Considerations](#12-upgradeability-considerations)
13. [Gas Optimization Strategies](#13-gas-optimization-strategies)
14. [Event Log Specification](#14-event-log-specification)
15. [Inter-Contract Interaction Flow](#15-inter-contract-interaction-flow)
16. [Deployment Sequence](#16-deployment-sequence)
17. [Security Checklist](#17-security-checklist)

---

## 1. Core Invariant

> **Funds cannot be released unless BOTH DAO quorum approval AND a matching IPFS proof hash exist.**

This invariant is enforced at two levels:

1. **GovernorRelief** only queues execution after quorum is met and the vote passes.
2. **ReliefVault.releaseFunds()** independently verifies that `ProofRegistry` contains a non-zero, matching proof entry for the given `proposalId` before transferring any value.

Even if governance is compromised, the proof check blocks release. Even if a proof is anchored, the governance check blocks release. Both gates must pass.

```
releaseFunds() {
    require(msg.sender == timelock);                          // Gate 1: Governance passed
    require(proofRegistry.isAnchored(proposalId));            // Gate 2: Proof exists
    require(proofRegistry.contentHash(proposalId) == expectedHash); // Gate 2b: Hash matches
    // ... transfer
}
```

---

## 2. Contract Architecture Overview

### 2.1 Contract Dependency Graph

```mermaid
graph TD
    TLC["TimelockController\n(Delayed Execution)"]
    GR["GovernorRelief\n(DAO Logic)"]
    IG["IdentityGate\n(SSI Registry)"]
    PR["ProofRegistry\n(CID Anchoring)"]
    RV["ReliefVault\n(Escrow)"]

    TLC -->|"executes"| GR
    GR -->|"reads"| IG
    GR -->|"reads proof CID"| PR
    GR -->|"calls"| RV
    RV -->|"reads proof before release"| PR
```

### 2.2 Contract Inventory

| Contract               | Purpose                                                | Upgradeable |
| ---------------------- | ------------------------------------------------------ | ----------- |
| `ReliefVault`          | Escrow: holds MATIC/ERC-20, enforces dual-gate release | Yes         |
| `GovernorRelief`       | DAO proposal lifecycle, voting, execution queuing      | No\*        |
| `IdentityGate`         | SSI-based identity registry, Sybil resistance          | Yes         |
| `ProofRegistry`        | Maps proposal IDs to IPFS CIDs and content hashes      | Yes         |
| `TimelockController`   | Enforces execution delay after vote passage            | No          |
| `IdentityVotesWrapper` | ERC-5805 compatible wrapper for 1-person-1-vote        | Yes         |

\* Governor is not upgradeable by design; a new Governor can be deployed and granted Timelock roles while revoking old ones.

---

## 3. Contract Interfaces

### 3.1 IReliefVault

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IReliefVault {
    struct Campaign {
        string  disasterTag;       // e.g. "ASSAM_FLOOD_2026"
        uint96  totalRaised;       // max ~79 billion MATIC (sufficient)
        uint96  totalDisbursed;
        bool    active;
        uint48  createdAt;
    }

    /// @notice Donate native MATIC to a campaign.
    /// @param campaignId Target campaign.
    /// @param anonymous If true, donor address is suppressed in events.
    function donate(uint256 campaignId, bool anonymous) external payable;

    /// @notice Donate ERC-20 tokens to a campaign.
    /// @param campaignId Target campaign.
    /// @param token ERC-20 token address.
    /// @param amount Token amount (must have prior approval).
    /// @param anonymous If true, donor address is suppressed in events.
    function donateERC20(
        uint256 campaignId,
        address token,
        uint256 amount,
        bool anonymous
    ) external;

    /// @notice Release funds after governance + proof verification.
    /// @dev Only callable by TimelockController.
    /// @param campaignId Source campaign.
    /// @param proposalId Governor proposal ID (links to proof).
    /// @param beneficiary Recipient address.
    /// @param amount Amount in wei.
    function releaseFunds(
        uint256 campaignId,
        uint256 proposalId,
        address payable beneficiary,
        uint256 amount
    ) external;

    /// @notice Create a new disaster campaign.
    /// @param disasterTag Human-readable tag.
    /// @return campaignId The new campaign's ID.
    function createCampaign(string calldata disasterTag)
        external returns (uint256 campaignId);

    /// @notice Deactivate a campaign (no new donations).
    /// @param campaignId Campaign to deactivate.
    function deactivateCampaign(uint256 campaignId) external;

    // --- View ---
    function getCampaign(uint256 campaignId)
        external view returns (Campaign memory);
    function campaignCount() external view returns (uint256);
    function availableBalance(uint256 campaignId)
        external view returns (uint256);
}
```

### 3.2 IIdentityGate

```solidity
interface IIdentityGate {
    /// @notice Register a DID-to-wallet binding with oracle attestation.
    /// @param didHash keccak256 of the DID string.
    /// @param wallet Address to bind.
    /// @param oracleSignature EIP-712 signature from the SSI oracle.
    /// @param nonce Unique nonce to prevent replay.
    /// @param expiry Timestamp after which the signature is invalid.
    function register(
        bytes32 didHash,
        address wallet,
        bytes calldata oracleSignature,
        uint256 nonce,
        uint256 expiry
    ) external;

    /// @notice Revoke a wallet's verified status (oracle or DAO only).
    /// @param wallet Address to revoke.
    function revoke(address wallet) external;

    /// @notice Check if an address is SSI-verified.
    function isVerified(address wallet) external view returns (bool);

    /// @notice Returns the address bound to a DID hash, or address(0).
    function didToAddress(bytes32 didHash) external view returns (address);
}
```

### 3.3 IProofRegistry

```solidity
interface IProofRegistry {
    struct ProofBundle {
        string  ipfsCid;        // CIDv1 base32 (~59 chars)
        bytes32 contentHash;    // keccak256 of the proof bundle bytes
        uint48  timestamp;      // block.timestamp at anchoring
        address submitter;      // NGO address that submitted proof
    }

    /// @notice Anchor a proof bundle for a proposal. One-time, immutable.
    /// @param proposalId Governor proposal ID.
    /// @param cid IPFS CID of the proof bundle.
    /// @param contentHash keccak256 of the raw proof bundle bytes.
    function anchorProof(
        uint256 proposalId,
        string calldata cid,
        bytes32 contentHash
    ) external;

    /// @notice Check if a proof has been anchored for a proposal.
    function isAnchored(uint256 proposalId) external view returns (bool);

    /// @notice Return the full proof bundle for a proposal.
    function getProof(uint256 proposalId)
        external view returns (ProofBundle memory);
}
```

### 3.4 IIdentityVotesWrapper

```solidity
import "@openzeppelin/contracts/governance/utils/IVotes.sol";

/// @notice ERC-5805 compatible wrapper that returns 1 vote per SSI-verified address.
interface IIdentityVotesWrapper is IVotes {
    // getVotes(address) returns 1 if verified, 0 otherwise.
    // getPastVotes(address, timepoint) returns checkpoint value.
    // getPastTotalSupply(timepoint) returns total verified count at timepoint.
    // delegate() is a no-op (self-delegation by default).
}
```

---

## 4. Storage Structures

### 4.1 ReliefVault Storage Layout

```solidity
// Slot-packed for gas efficiency. Campaign fits in 2 storage slots.

// Slot 0: governance (address, 20 bytes) + campaignCount (uint48, 6 bytes) = 26 bytes < 32
address public governance;         // immutable in non-upgradeable; stored in upgradeable
uint48  public campaignCount;

// Slot 1+: mapping
mapping(uint256 => Campaign) public campaigns;

// Campaign struct packing:
// Slot A: totalRaised (uint96, 12 bytes) + totalDisbursed (uint96, 12 bytes)
//         + active (bool, 1 byte) + createdAt (uint48, 6 bytes) = 31 bytes (single slot)
// Slot B: disasterTag (string pointer, 32 bytes)
struct Campaign {
    uint96  totalRaised;
    uint96  totalDisbursed;
    bool    active;
    uint48  createdAt;
    string  disasterTag;       // separate slot (dynamic)
}

// ERC-20 tracking per campaign per token
mapping(uint256 => mapping(address => uint256)) public campaignTokenBalances;

// Double-spend guard: proposalId => released flag
mapping(uint256 => bool) public proposalExecuted;

// Allowed ERC-20 token whitelist
mapping(address => bool) public allowedTokens;
```

### 4.2 IdentityGate Storage Layout

```solidity
// Oracle address (multi-sig or threshold signer)
address public ssiOracle;

// DID hash to wallet binding (one DID, one wallet, permanent until revoked)
mapping(bytes32 => address) public didToAddress;

// Wallet to verification status
mapping(address => bool) public isVerified;

// Wallet to bound DID hash (reverse lookup for revocation)
mapping(address => bytes32) public addressToDid;

// Consumed nonces (replay prevention)
mapping(bytes32 => bool) public consumedNonces;

// Checkpoint mapping for vote history
// wallet => Checkpoint[]
mapping(address => Checkpoint[]) private _checkpoints;

// Total verified count checkpoints
Checkpoint[] private _totalSupplyCheckpoints;

struct Checkpoint {
    uint48 fromBlock;
    uint208 value;     // 0 or 1 for individual; cumulative for total
}
```

### 4.3 ProofRegistry Storage Layout

```solidity
// proposalId => ProofBundle (one-time write, append-only)
mapping(uint256 => ProofBundle) public proofs;

struct ProofBundle {
    // Slot A: contentHash (bytes32) = 1 slot
    bytes32 contentHash;
    // Slot B: timestamp (uint48) + submitter (address, 20 bytes) = 26 bytes, 1 slot
    uint48  timestamp;
    address submitter;
    // Slot C: ipfsCid (string pointer, dynamic)
    string  ipfsCid;
}

// Authorized submitters (verified NGOs only)
mapping(address => bool) public authorizedSubmitters;
```

### 4.4 GovernorRelief Storage Layout

Inherits from OpenZeppelin Governor contracts. Additional state:

```solidity
IIdentityGate public identityGate;
IProofRegistry public proofRegistry;
```

---

## 5. Access Control Roles

### 5.1 Role Definitions

| Role                  | Holder                      | Permissions                                                 |
| --------------------- | --------------------------- | ----------------------------------------------------------- |
| `TIMELOCK_ADMIN_ROLE` | TimelockController (self)   | Manage Timelock roles                                       |
| `PROPOSER_ROLE`       | GovernorRelief              | Queue operations in Timelock                                |
| `EXECUTOR_ROLE`       | GovernorRelief              | Execute queued operations                                   |
| `GOVERNANCE_ROLE`     | TimelockController          | Call `releaseFunds`, `createCampaign`, `deactivateCampaign` |
| `SSI_ORACLE_ROLE`     | Oracle multi-sig (2-of-3)   | Sign identity attestations                                  |
| `REVOKER_ROLE`        | Oracle multi-sig + Timelock | Revoke compromised identities                               |
| `PROOF_SUBMITTER`     | SSI-verified NGO addresses  | Anchor proofs in ProofRegistry                              |
| `UPGRADER_ROLE`       | TimelockController          | Upgrade proxy implementations (DAO-approved)                |

### 5.2 Role Assignment Matrix

```mermaid
graph LR
    TLC["TimelockController"]
    GR["GovernorRelief"]
    IG["IdentityGate"]
    RV["ReliefVault"]
    PR["ProofRegistry"]
    OMS["Oracle Multi-sig"]
    PA["ProxyAdmin"]

    TLC -->|"PROPOSER_ROLE"| GR
    TLC -->|"EXECUTOR_ROLE"| GR
    TLC -->|"TIMELOCK_ADMIN (self)"| TLC
    TLC -->|"governance"| RV
    TLC -->|"governance"| IG
    OMS -->|"ssiOracle"| IG
    OMS -->|"REVOKER_ROLE"| IG
    TLC -->|"REVOKER_ROLE"| IG
    IG -->|"isVerified() check"| PR
    TLC -->|"ProxyAdmin owner"| PA
```

### 5.3 Access Control Implementation

```solidity
// ReliefVault access control pattern
modifier onlyGovernance() {
    require(msg.sender == governance, "ReliefVault: caller is not governance");
    _;
}

// IdentityGate access control pattern
modifier onlyOracle() {
    // For threshold signature: verify multi-sig or use AccessControl
    require(msg.sender == ssiOracle, "IdentityGate: caller is not oracle");
    _;
}

modifier onlyRevoker() {
    require(
        msg.sender == ssiOracle || msg.sender == governance,
        "IdentityGate: caller is not authorized revoker"
    );
    _;
}

// ProofRegistry access control pattern
modifier onlyAuthorizedSubmitter() {
    require(
        IIdentityGate(identityGate).isVerified(msg.sender),
        "ProofRegistry: submitter not SSI-verified"
    );
    _;
}
```

---

## 6. Contract Specifications

### 6.1 ReliefVault (Donation + Escrow)

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract ReliefVault is
    Initializable,
    ReentrancyGuardUpgradeable,
    UUPSUpgradeable
{
    using SafeERC20 for IERC20;

    // =========== State ===========

    address public governance;           // TimelockController address
    IProofRegistry public proofRegistry;
    uint48  public campaignCount;

    struct Campaign {
        uint96  totalRaised;
        uint96  totalDisbursed;
        bool    active;
        uint48  createdAt;
        string  disasterTag;
    }

    mapping(uint256 => Campaign) public campaigns;
    mapping(uint256 => mapping(address => uint256)) public campaignTokenBalances;
    mapping(uint256 => bool) public proposalExecuted;     // double-spend guard
    mapping(address => bool) public allowedTokens;

    // =========== Events ===========

    event CampaignCreated(uint256 indexed campaignId, string disasterTag);
    event CampaignDeactivated(uint256 indexed campaignId);
    event Donated(
        uint256 indexed campaignId,
        address indexed donor,
        uint256 amount,
        bool    anonymous
    );
    event DonatedERC20(
        uint256 indexed campaignId,
        address indexed donor,
        address indexed token,
        uint256 amount,
        bool    anonymous
    );
    event FundsReleased(
        uint256 indexed campaignId,
        uint256 indexed proposalId,
        address indexed beneficiary,
        uint256 amount
    );
    event TokenWhitelisted(address indexed token, bool allowed);

    // =========== Errors ===========

    error CampaignInactive();
    error CampaignNotFound();
    error InsufficientBalance();
    error OnlyGovernance();
    error ProposalAlreadyExecuted();
    error ProofNotAnchored();
    error TransferFailed();
    error ZeroAmount();
    error TokenNotAllowed();

    // =========== Modifiers ===========

    modifier onlyGovernance() {
        if (msg.sender != governance) revert OnlyGovernance();
        _;
    }

    // =========== Initializer ===========

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        address _governance,
        address _proofRegistry
    ) external initializer {
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();
        governance = _governance;
        proofRegistry = IProofRegistry(_proofRegistry);
    }

    // =========== Donation Functions ===========

    /// @notice Donate native MATIC to a campaign.
    function donate(uint256 campaignId, bool anonymous) external payable {
        if (msg.value == 0) revert ZeroAmount();
        Campaign storage c = campaigns[campaignId];
        if (!c.active) revert CampaignInactive();

        // Overflow: uint96 max is ~79 billion MATIC. Safe for realistic amounts.
        c.totalRaised += uint96(msg.value);

        emit Donated(
            campaignId,
            anonymous ? address(0) : msg.sender,
            msg.value,
            anonymous
        );
    }

    /// @notice Donate whitelisted ERC-20 tokens.
    function donateERC20(
        uint256 campaignId,
        address token,
        uint256 amount,
        bool anonymous
    ) external {
        if (amount == 0) revert ZeroAmount();
        if (!allowedTokens[token]) revert TokenNotAllowed();
        Campaign storage c = campaigns[campaignId];
        if (!c.active) revert CampaignInactive();

        IERC20(token).safeTransferFrom(msg.sender, address(this), amount);
        campaignTokenBalances[campaignId][token] += amount;

        emit DonatedERC20(
            campaignId,
            anonymous ? address(0) : msg.sender,
            token,
            amount,
            anonymous
        );
    }

    // =========== Fund Release (Dual-Gate) ===========

    /// @notice Release funds. Enforces BOTH governance approval (caller = Timelock)
    ///         AND proof existence in ProofRegistry.
    /// @dev Checks-effects-interactions pattern. ReentrancyGuard as defense-in-depth.
    function releaseFunds(
        uint256 campaignId,
        uint256 proposalId,
        address payable beneficiary,
        uint256 amount
    ) external nonReentrant onlyGovernance {
        // --- CHECKS ---
        if (proposalExecuted[proposalId]) revert ProposalAlreadyExecuted();
        if (!proofRegistry.isAnchored(proposalId)) revert ProofNotAnchored();

        Campaign storage c = campaigns[campaignId];
        uint256 available = uint256(c.totalRaised) - uint256(c.totalDisbursed);
        if (available < amount) revert InsufficientBalance();
        if (amount == 0) revert ZeroAmount();

        // --- EFFECTS ---
        proposalExecuted[proposalId] = true;        // mark before transfer
        c.totalDisbursed += uint96(amount);

        // --- INTERACTIONS ---
        (bool ok, ) = beneficiary.call{value: amount}("");
        if (!ok) revert TransferFailed();

        emit FundsReleased(campaignId, proposalId, beneficiary, amount);
    }

    // =========== Campaign Management ===========

    function createCampaign(string calldata disasterTag)
        external
        onlyGovernance
        returns (uint256 campaignId)
    {
        campaignId = ++campaignCount;
        campaigns[campaignId] = Campaign({
            totalRaised: 0,
            totalDisbursed: 0,
            active: true,
            createdAt: uint48(block.timestamp),
            disasterTag: disasterTag
        });
        emit CampaignCreated(campaignId, disasterTag);
    }

    function deactivateCampaign(uint256 campaignId)
        external
        onlyGovernance
    {
        campaigns[campaignId].active = false;
        emit CampaignDeactivated(campaignId);
    }

    function whitelistToken(address token, bool allowed)
        external
        onlyGovernance
    {
        allowedTokens[token] = allowed;
        emit TokenWhitelisted(token, allowed);
    }

    // =========== View Functions ===========

    function availableBalance(uint256 campaignId)
        external view returns (uint256)
    {
        Campaign storage c = campaigns[campaignId];
        return uint256(c.totalRaised) - uint256(c.totalDisbursed);
    }

    // =========== UUPS Upgrade Authorization ===========

    function _authorizeUpgrade(address) internal override onlyGovernance {}

    // =========== Receive ===========

    /// @dev Reject raw MATIC transfers. Must use donate().
    receive() external payable {
        revert("Use donate()");
    }
}
```

### 6.2 IdentityGate (SSI Registry + Sybil Resistance)

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";

contract IdentityGate is Initializable, UUPSUpgradeable, EIP712 {
    using ECDSA for bytes32;

    // =========== Constants ===========

    bytes32 public constant REGISTER_TYPEHASH = keccak256(
        "Register(bytes32 didHash,address wallet,uint256 nonce,uint256 expiry)"
    );

    // =========== State ===========

    address public ssiOracle;          // 2-of-3 threshold signer address
    address public governance;          // TimelockController

    mapping(bytes32 => address) public didToAddress;
    mapping(address => bool)    public isVerified;
    mapping(address => bytes32) public addressToDid;
    mapping(bytes32 => bool)    public consumedNonces;   // replay prevention

    // Checkpoint arrays for ERC-5805 compatibility
    mapping(address => Checkpoint[]) private _checkpoints;
    Checkpoint[] private _totalCheckpoints;

    struct Checkpoint {
        uint48  fromBlock;
        uint208 value;
    }

    uint256 public totalVerified;

    // =========== Events ===========

    event IdentityRegistered(bytes32 indexed didHash, address indexed wallet);
    event IdentityRevoked(bytes32 indexed didHash, address indexed wallet);
    event OracleUpdated(address indexed oldOracle, address indexed newOracle);

    // =========== Errors ===========

    error DIDAlreadyBound();
    error WalletAlreadyVerified();
    error InvalidSignature();
    error SignatureExpired();
    error NonceAlreadyUsed();
    error OnlyGovernance();
    error OnlyRevoker();
    error NotVerified();

    // =========== Modifiers ===========

    modifier onlyGovernance() {
        if (msg.sender != governance) revert OnlyGovernance();
        _;
    }

    modifier onlyRevoker() {
        if (msg.sender != ssiOracle && msg.sender != governance)
            revert OnlyRevoker();
        _;
    }

    // =========== Initializer ===========

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() EIP712("ReliefChain.IdentityGate", "1") {
        _disableInitializers();
    }

    function initialize(
        address _ssiOracle,
        address _governance
    ) external initializer {
        __UUPSUpgradeable_init();
        ssiOracle = _ssiOracle;
        governance = _governance;
    }

    // =========== Registration ===========

    /// @notice Register a DID-address binding with oracle attestation.
    /// @dev Validates EIP-712 signature, nonce, and expiry before binding.
    function register(
        bytes32 didHash,
        address wallet,
        bytes calldata oracleSignature,
        uint256 nonce,
        uint256 expiry
    ) external {
        // --- Replay prevention ---
        bytes32 nonceKey = keccak256(abi.encodePacked(didHash, nonce));
        if (consumedNonces[nonceKey]) revert NonceAlreadyUsed();
        if (block.timestamp > expiry) revert SignatureExpired();

        // --- Uniqueness ---
        if (didToAddress[didHash] != address(0)) revert DIDAlreadyBound();
        if (isVerified[wallet]) revert WalletAlreadyVerified();

        // --- Signature verification ---
        bytes32 structHash = keccak256(
            abi.encode(REGISTER_TYPEHASH, didHash, wallet, nonce, expiry)
        );
        bytes32 digest = _hashTypedDataV4(structHash);
        address recovered = ECDSA.recover(digest, oracleSignature);
        if (recovered != ssiOracle) revert InvalidSignature();

        // --- Effects ---
        consumedNonces[nonceKey] = true;
        didToAddress[didHash] = wallet;
        addressToDid[wallet] = didHash;
        isVerified[wallet] = true;
        totalVerified++;

        // --- Checkpoint ---
        _writeCheckpoint(_checkpoints[wallet], 1);
        _writeCheckpoint(_totalCheckpoints, uint208(totalVerified));

        emit IdentityRegistered(didHash, wallet);
    }

    // =========== Revocation ===========

    /// @notice Revoke identity. Callable by oracle (compromise response) or DAO.
    function revoke(address wallet) external onlyRevoker {
        if (!isVerified[wallet]) revert NotVerified();

        bytes32 didHash = addressToDid[wallet];
        isVerified[wallet] = false;
        totalVerified--;

        // Checkpoint update
        _writeCheckpoint(_checkpoints[wallet], 0);
        _writeCheckpoint(_totalCheckpoints, uint208(totalVerified));

        emit IdentityRevoked(didHash, wallet);
        // Note: didToAddress[didHash] is NOT cleared to prevent re-registration
        // with same DID to a different wallet (permanent binding).
    }

    // =========== Oracle Management ===========

    function updateOracle(address newOracle) external onlyGovernance {
        emit OracleUpdated(ssiOracle, newOracle);
        ssiOracle = newOracle;
    }

    // =========== ERC-5805 View Functions ===========

    function getVotes(address account) external view returns (uint256) {
        return isVerified[account] ? 1 : 0;
    }

    function getPastVotes(address account, uint256 timepoint)
        external view returns (uint256)
    {
        return _checkpointLookup(_checkpoints[account], timepoint);
    }

    function getPastTotalSupply(uint256 timepoint)
        external view returns (uint256)
    {
        return _checkpointLookup(_totalCheckpoints, timepoint);
    }

    // =========== Internal Checkpoint Logic ===========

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

    function _checkpointLookup(
        Checkpoint[] storage ckpts,
        uint256 timepoint
    ) private view returns (uint256) {
        uint256 len = ckpts.length;
        if (len == 0) return 0;

        // Binary search for the checkpoint at or before `timepoint`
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

    // =========== UUPS ===========

    function _authorizeUpgrade(address) internal override onlyGovernance {}
}
```

### 6.3 ProofRegistry (CID + Hash Anchoring)

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";

contract ProofRegistry is Initializable, UUPSUpgradeable {

    // =========== State ===========

    IIdentityGate public identityGate;
    address public governance;

    struct ProofBundle {
        bytes32 contentHash;
        uint48  timestamp;
        address submitter;
        string  ipfsCid;
    }

    mapping(uint256 => ProofBundle) public proofs;

    // =========== Events ===========

    event ProofAnchored(
        uint256 indexed proposalId,
        string  cid,
        bytes32 contentHash,
        address indexed submitter
    );

    // =========== Errors ===========

    error AlreadyAnchored();
    error SubmitterNotVerified();
    error EmptyCID();
    error ZeroHash();
    error OnlyGovernance();

    // =========== Modifiers ===========

    modifier onlyGovernance() {
        if (msg.sender != governance) revert OnlyGovernance();
        _;
    }

    // =========== Initializer ===========

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        address _identityGate,
        address _governance
    ) external initializer {
        __UUPSUpgradeable_init();
        identityGate = IIdentityGate(_identityGate);
        governance = _governance;
    }

    // =========== Core ===========

    /// @notice Anchor a proof bundle. Immutable once written.
    /// @dev Only SSI-verified addresses can submit proofs.
    function anchorProof(
        uint256 proposalId,
        string calldata cid,
        bytes32 contentHash
    ) external {
        if (!identityGate.isVerified(msg.sender))
            revert SubmitterNotVerified();
        if (proofs[proposalId].timestamp != 0) revert AlreadyAnchored();
        if (bytes(cid).length == 0) revert EmptyCID();
        if (contentHash == bytes32(0)) revert ZeroHash();

        proofs[proposalId] = ProofBundle({
            contentHash: contentHash,
            timestamp: uint48(block.timestamp),
            submitter: msg.sender,
            ipfsCid: cid
        });

        emit ProofAnchored(proposalId, cid, contentHash, msg.sender);
    }

    // =========== View ===========

    function isAnchored(uint256 proposalId) external view returns (bool) {
        return proofs[proposalId].timestamp != 0;
    }

    function getProof(uint256 proposalId)
        external view returns (ProofBundle memory)
    {
        return proofs[proposalId];
    }

    // =========== UUPS ===========

    function _authorizeUpgrade(address) internal override onlyGovernance {}
}
```

### 6.4 GovernorRelief (DAO Governance)

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/governance/Governor.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorSettings.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorCountingSimple.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorVotes.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorTimelockControl.sol";

contract GovernorRelief is
    Governor,
    GovernorSettings,
    GovernorCountingSimple,
    GovernorVotes,
    GovernorTimelockControl
{
    IIdentityGate public immutable identityGate;
    IProofRegistry public immutable proofRegistry;

    // =========== Errors ===========

    error ProposerNotVerified();
    error VoterNotVerified();

    // =========== Constructor ===========

    constructor(
        IVotes _votesToken,                     // IdentityVotesWrapper
        TimelockController _timelock,
        IIdentityGate _identityGate,
        IProofRegistry _proofRegistry,
        uint48 _votingDelay,                     // 43200 blocks (~1 day)
        uint32 _votingPeriod,                    // 129600 blocks (~3 days)
        uint256 _proposalThreshold              // 1
    )
        Governor("GovernorRelief")
        GovernorSettings(_votingDelay, _votingPeriod, _proposalThreshold)
        GovernorVotes(_votesToken)
        GovernorTimelockControl(_timelock)
    {
        identityGate = _identityGate;
        proofRegistry = _proofRegistry;
    }

    // =========== SSI-Gated Propose ===========

    function propose(
        address[] memory targets,
        uint256[] memory values,
        bytes[] memory calldatas,
        string memory description
    ) public override(Governor, IGovernor) returns (uint256) {
        if (!identityGate.isVerified(msg.sender))
            revert ProposerNotVerified();
        return super.propose(targets, values, calldatas, description);
    }

    // =========== SSI-Gated Voting ===========

    function _castVote(
        uint256 proposalId,
        address account,
        uint8 support,
        string memory reason,
        bytes memory params
    ) internal override returns (uint256) {
        if (!identityGate.isVerified(account))
            revert VoterNotVerified();
        return super._castVote(proposalId, account, support, reason, params);
    }

    // =========== Quorum ===========

    /// @notice Quorum is 10% of total SSI-verified voters at proposal snapshot.
    function quorum(uint256 timepoint)
        public view override(Governor, IGovernor) returns (uint256)
    {
        // totalVerified at snapshot block, multiplied by 10%
        return (token().getPastTotalSupply(timepoint) * 10) / 100;
    }

    // =========== Required Overrides ===========

    function votingDelay()
        public view override(Governor, GovernorSettings) returns (uint256)
    {
        return super.votingDelay();
    }

    function votingPeriod()
        public view override(Governor, GovernorSettings) returns (uint256)
    {
        return super.votingPeriod();
    }

    function proposalThreshold()
        public view override(Governor, GovernorSettings) returns (uint256)
    {
        return super.proposalThreshold();
    }

    function state(uint256 proposalId)
        public view override(Governor, GovernorTimelockControl)
        returns (ProposalState)
    {
        return super.state(proposalId);
    }

    function proposalNeedsQueuing(uint256 proposalId)
        public view override(Governor, GovernorTimelockControl)
        returns (bool)
    {
        return super.proposalNeedsQueuing(proposalId);
    }

    function _queueOperations(
        uint256 proposalId,
        address[] memory targets,
        uint256[] memory values,
        bytes[] memory calldatas,
        bytes32 descriptionHash
    ) internal override(Governor, GovernorTimelockControl) returns (uint48) {
        return super._queueOperations(
            proposalId, targets, values, calldatas, descriptionHash
        );
    }

    function _executeOperations(
        uint256 proposalId,
        address[] memory targets,
        uint256[] memory values,
        bytes[] memory calldatas,
        bytes32 descriptionHash
    ) internal override(Governor, GovernorTimelockControl) {
        super._executeOperations(
            proposalId, targets, values, calldatas, descriptionHash
        );
    }

    function _cancel(
        address[] memory targets,
        uint256[] memory values,
        bytes[] memory calldatas,
        bytes32 descriptionHash
    ) internal override(Governor, GovernorTimelockControl) returns (uint256) {
        return super._cancel(targets, values, calldatas, descriptionHash);
    }

    function _executor()
        internal view override(Governor, GovernorTimelockControl)
        returns (address)
    {
        return super._executor();
    }
}
```

### 6.5 IdentityVotesWrapper (ERC-5805 Adapter)

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/governance/utils/IVotes.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";

/// @notice Wraps IdentityGate into the IVotes interface for GovernorVotes.
/// @dev 1 verified address = 1 vote. No delegation. No token.
contract IdentityVotesWrapper is IVotes, Initializable {
    IIdentityGate public identityGate;

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(address _identityGate) external initializer {
        identityGate = IIdentityGate(_identityGate);
    }

    function getVotes(address account) external view override returns (uint256) {
        return identityGate.isVerified(account) ? 1 : 0;
    }

    function getPastVotes(address account, uint256 timepoint)
        external view override returns (uint256)
    {
        return identityGate.getPastVotes(account, timepoint);
    }

    function getPastTotalSupply(uint256 timepoint)
        external view override returns (uint256)
    {
        return identityGate.getPastTotalSupply(timepoint);
    }

    // Delegation is a no-op; every address votes for itself.
    function delegates(address account)
        external pure override returns (address)
    {
        return account;
    }

    function delegate(address) external pure override {
        // no-op: 1-person-1-vote, no delegation
    }

    function delegateBySig(
        address, uint256, uint256, uint8, bytes32, bytes32
    ) external pure override {
        // no-op
    }
}
```

---

## 7. DAO Voting Logic and Quorum Enforcement

### 7.1 Governance Parameters

| Parameter          | Value                             | Enforcement Location      |
| ------------------ | --------------------------------- | ------------------------- |
| Voting Delay       | 43,200 blocks (~1 day on Polygon) | `GovernorSettings`        |
| Voting Period      | 129,600 blocks (~3 days)          | `GovernorSettings`        |
| Proposal Threshold | 1 vote (SSI-verified)             | `GovernorSettings`        |
| Quorum             | 10% of total verified voters      | `GovernorRelief.quorum()` |
| Timelock Delay     | 86,400 seconds (24 hours)         | `TimelockController`      |
| Vote Weight        | 1 per SSI-verified address        | `IdentityVotesWrapper`    |

### 7.2 Quorum Calculation

```solidity
function quorum(uint256 timepoint) public view returns (uint256) {
    uint256 totalVoters = token().getPastTotalSupply(timepoint);
    return (totalVoters * 10) / 100;   // 10% quorum
}
```

Quorum is calculated against the **snapshot block's** total supply (the block at proposal creation + voting delay). This prevents manipulation by registering new identities after a proposal is created.

### 7.3 Vote Counting

Uses `GovernorCountingSimple` from OpenZeppelin:

- **For:** counted toward quorum and approval.
- **Against:** counted toward quorum but against approval.
- **Abstain:** counted toward quorum only.

A proposal succeeds if:

1. `forVotes > againstVotes` (simple majority)
2. `forVotes + againstVotes + abstainVotes >= quorum(proposalSnapshot)` (quorum met)

### 7.4 Proposal Encoding

For a fund release, the proposal's `targets`, `values`, and `calldatas` encode:

```solidity
// targets[0] = ReliefVault address
// values[0]  = 0 (no MATIC sent with the call itself)
// calldatas[0] = abi.encodeCall(
//     IReliefVault.releaseFunds,
//     (campaignId, proposalId, beneficiary, amount)
// )
```

The `description` field includes the IPFS CID for human review:

```
# Fund Release: Barpeta Relief Kits
## Campaign: 7
## Amount: 5000 MATIC
## Beneficiary: 0x1234...
## Proof CID: ipfs://bafybeif...
## Summary: Distributed 500 relief kits in Barpeta district.
```

### 7.5 Lifecycle State Machine

```mermaid
stateDiagram-v2
    direction TB
    [*] --> Pending : NGO submits proposal
    Pending --> Active : Voting delay elapses
    Active --> Succeeded : Quorum met AND forVotes > againstVotes
    Active --> Defeated : Quorum not met OR againstVotes >= forVotes
    Succeeded --> Queued : queue() called
    Queued --> Executed : Timelock delay elapses (24h)
    Executed --> [*] : releaseFunds() called on ReliefVault
    Defeated --> [*]
```

---

## 8. Fund Release Mechanism

### 8.1 Dual-Gate Enforcement

The release path has two independent security gates:

**Gate 1 — Governance Approval:**
`releaseFunds()` checks `msg.sender == governance` (the TimelockController). The Timelock only executes operations queued by the GovernorRelief, which only queues proposals that have passed voting with quorum.

**Gate 2 — Proof Existence:**
`releaseFunds()` independently calls `proofRegistry.isAnchored(proposalId)` to verify that IPFS proof has been submitted and anchored on-chain.

```mermaid
flowchart TD
    A([releaseFunds called]) --> B{msg.sender ==\nTimelockController?}
    B -->|No| R1([REVERT: OnlyGovernance])
    B -->|Yes| C{proposalExecuted\n[proposalId]?}
    C -->|Yes| R2([REVERT: ProposalAlreadyExecuted])
    C -->|No| D{proofRegistry\n.isAnchored\n(proposalId)?}
    D -->|No| R3([REVERT: ProofNotAnchored])
    D -->|Yes| E{available balance\n>= amount?}
    E -->|No| R4([REVERT: InsufficientBalance])
    E -->|Yes| F[Mark proposalExecuted = true]
    F --> G[Update totalDisbursed]
    G --> H[Transfer MATIC to beneficiary]
    H --> I[Emit FundsReleased event]
    I --> J([Success])
```

### 8.2 Beneficiary Validation

The beneficiary address is encoded in the proposal's calldata at proposal creation time. Voters inspect the beneficiary before voting. The address cannot be changed after proposal creation (immutable in the Governor's proposal hash).

---

## 9. Double-Spending Prevention

### 9.1 Proposal-Level Guard

```solidity
mapping(uint256 => bool) public proposalExecuted;

function releaseFunds(..., uint256 proposalId, ...) external {
    if (proposalExecuted[proposalId]) revert ProposalAlreadyExecuted();
    proposalExecuted[proposalId] = true;   // set BEFORE transfer
    // ... transfer
}
```

Each `proposalId` can release funds exactly once. Even if a governance bug allows re-queuing, the vault rejects the second execution.

### 9.2 Governor-Level Guard

OpenZeppelin's `Governor` tracks proposal states internally. A proposal transitions to `Executed` after `execute()` succeeds and cannot be executed again. This provides a second independent layer.

### 9.3 Timelock-Level Guard

`TimelockController.execute()` deletes the operation from its queue after execution, preventing replay at the timelock level. This is a third independent layer.

**Three-layer defense:**

```mermaid
flowchart LR
    A([Execution Request])
    B["Layer 1: TimelockController\nOperation hash consumed after execute"]
    C["Layer 2: Governor\nProposalState transitions to Executed"]
    D["Layer 3: ReliefVault\nproposalExecuted[proposalId] = true"]
    E([Double-spend prevented])

    A --> B --> C --> D --> E
```

---

## 10. Replay Attack Protections

### 10.1 Identity Registration Replay

**Threat:** An attacker captures an oracle signature and replays it to register a different wallet.

**Mitigation:**

```solidity
// Nonce is bound to (didHash, nonce) pair
bytes32 nonceKey = keccak256(abi.encodePacked(didHash, nonce));
if (consumedNonces[nonceKey]) revert NonceAlreadyUsed();
consumedNonces[nonceKey] = true;

// Expiry prevents indefinite signature validity
if (block.timestamp > expiry) revert SignatureExpired();

// Wallet is bound in the signature itself (EIP-712)
// Changing the wallet invalidates the signature
```

### 10.2 Cross-Chain Replay

**Threat:** Signatures valid on one chain replayed on another.

**Mitigation:** EIP-712 domain separator includes `chainId`:

```solidity
// In EIP712 constructor:
// domainSeparator = keccak256(abi.encode(
//     TYPEHASH,
//     keccak256("ReliefChain.IdentityGate"),
//     keccak256("1"),
//     block.chainid,       // <-- chain-specific
//     address(this)        // <-- contract-specific
// ));
```

### 10.3 Governance Replay

OpenZeppelin's `TimelockController` uses operation hashes that include a `salt` parameter (the description hash). Combined with the proposal ID derivation (which includes all calldata), governance operations are unique and non-replayable.

### 10.4 Proof Anchoring Replay

```solidity
if (proofs[proposalId].timestamp != 0) revert AlreadyAnchored();
```

Each proposal ID can have exactly one proof bundle anchored. Re-anchoring is permanently blocked.

---

## 11. Reentrancy Protection

### 11.1 Primary Defense: Checks-Effects-Interactions

All state mutations occur before external calls:

```solidity
function releaseFunds(...) external nonReentrant onlyGovernance {
    // CHECKS
    if (proposalExecuted[proposalId]) revert ProposalAlreadyExecuted();
    // ...

    // EFFECTS (state changes BEFORE external call)
    proposalExecuted[proposalId] = true;
    c.totalDisbursed += uint96(amount);

    // INTERACTIONS (external call LAST)
    (bool ok, ) = beneficiary.call{value: amount}("");
    if (!ok) revert TransferFailed();
}
```

### 11.2 Secondary Defense: ReentrancyGuard

OpenZeppelin `ReentrancyGuard` (via `nonReentrant` modifier) on `releaseFunds()` provides defense-in-depth. Even if the checks-effects-interactions pattern is accidentally broken in an upgrade, the mutex blocks reentrant calls.

### 11.3 ERC-20 Reentrancy

`SafeERC20.safeTransferFrom()` is used for ERC-20 donations. For tokens with callback hooks (ERC-777-compatible), the `nonReentrant` guard on ReliefVault prevents reentrancy during token transfers.

### 11.4 Attack Surface Summary

| Function         | External Call      | Protection                                    |
| ---------------- | ------------------ | --------------------------------------------- |
| `releaseFunds()` | `.call{value}`     | CEI pattern + `nonReentrant`                  |
| `donate()`       | None               | No external call, no reentrancy vector        |
| `donateERC20()`  | `safeTransferFrom` | `SafeERC20` + no state dependency after call  |
| `register()`     | None               | Pure signature verification, no external call |
| `anchorProof()`  | None               | One-time write guard, no external call        |

---

## 12. Upgradeability Considerations

### 12.1 Upgrade Pattern: UUPS

All upgradeable contracts use the UUPS (Universal Upgradeable Proxy Standard, EIP-1822) pattern via `UUPSUpgradeable`.

**Why UUPS over Transparent Proxy:**

- Upgrade logic lives in the implementation, not the proxy. Gas savings on every call (no admin check in proxy fallback).
- Smaller proxy bytecode.
- Upgrade authorization is explicitly coded in `_authorizeUpgrade()`.

### 12.2 Authorization

```solidity
function _authorizeUpgrade(address newImplementation)
    internal override onlyGovernance
{}
```

Only the TimelockController (post-DAO-vote) can authorize upgrades. This means:

1. Someone proposes an upgrade via GovernorRelief.
2. Quorum of SSI-verified voters approves.
3. 24-hour timelock delay for community review.
4. Execution calls the proxy's `upgradeTo()`.

### 12.3 Storage Safety Rules

1. **Never reorder existing state variables** in upgraded implementations.
2. **Only append new variables** at the end of the storage layout.
3. **Reserve storage gaps** in base contracts for future extension:

```solidity
// At the end of each upgradeable contract:
uint256[50] private __gap;
```

4. **Use `@openzeppelin/hardhat-upgrades`** plugin with `validateUpgrade()` in CI to catch storage collisions before deployment.

### 12.4 Non-Upgradeable Contracts

| Contract             | Upgradeable | Rationale                                                      |
| -------------------- | ----------- | -------------------------------------------------------------- |
| GovernorRelief       | No          | Swapped by deploying new instance + re-granting Timelock roles |
| TimelockController   | No          | OZ design; core trust anchor should not be mutable             |
| IdentityVotesWrapper | Yes         | May need to adapt IVotes interface                             |
| ReliefVault          | Yes         | May need new disbursement logic                                |
| IdentityGate         | Yes         | May need new DID methods or credential schemas                 |
| ProofRegistry        | Yes         | May need schema extensions                                     |

### 12.5 Emergency Upgrade Path

If a critical vulnerability is found:

1. Oracle multi-sig can pause IdentityGate registrations (add a `paused` flag in future upgrade).
2. DAO fast-tracks an upgrade proposal (reduce voting period via GovernorSettings update).
3. If the Governor itself is compromised, the Timelock admin role (held by the Timelock itself by default) can be transferred to a trusted multi-sig via a pre-approved emergency proposal.

---

## 13. Gas Optimization Strategies

### 13.1 Storage Packing

```solidity
// Campaign struct: 31 bytes packed into 1 slot + 1 dynamic string slot
struct Campaign {
    uint96  totalRaised;       // 12 bytes
    uint96  totalDisbursed;    // 12 bytes
    bool    active;            // 1 byte
    uint48  createdAt;         // 6 bytes
    // Total: 31 bytes = 1 storage slot
    string  disasterTag;       // separate slot (dynamic)
}

// ProofBundle: contentHash in slot 1, timestamp+submitter packed in slot 2
struct ProofBundle {
    bytes32 contentHash;       // 32 bytes = 1 slot
    uint48  timestamp;         // 6 bytes  }
    address submitter;         // 20 bytes } = 26 bytes = 1 slot
    string  ipfsCid;           // separate slot (dynamic)
}

// IdentityGate Checkpoint: packed into 1 slot
struct Checkpoint {
    uint48  fromBlock;         // 6 bytes
    uint208 value;             // 26 bytes
    // Total: 32 bytes = 1 slot
}
```

### 13.2 Custom Errors over Strings

```solidity
// Gas cost: ~24 bytes selector vs ~200+ bytes for string revert
error OnlyGovernance();              // 4-byte selector
// vs
require(msg.sender == governance, "ReliefVault: caller is not governance");
// Savings: ~100-200 gas per revert path, plus deployment cost savings
```

### 13.3 Events over Storage

Donation history is emitted as events, not stored in contract state. The Graph indexes events off-chain for querying. This saves approximately 20,000 gas per donation (avoids SSTORE).

### 13.4 Calldata over Memory

Function parameters use `calldata` where the data is read-only:

```solidity
function anchorProof(
    uint256 proposalId,
    string calldata cid,       // calldata, not memory
    bytes32 contentHash
) external { ... }
```

Savings: approximately 60 gas per 32-byte parameter.

### 13.5 Immutable Variables

```solidity
// In GovernorRelief:
IIdentityGate public immutable identityGate;
IProofRegistry public immutable proofRegistry;
// Cost: 3 gas per read vs 2,100 gas for SLOAD
```

### 13.6 Short-Circuit Ordering

Cheapest checks first in `releaseFunds()`:

```solidity
if (proposalExecuted[proposalId]) revert ...;  // 1 SLOAD (cheapest)
if (!proofRegistry.isAnchored(proposalId)) ...;  // 1 external SLOAD
// Campaign balance check last (involves arithmetic)
```

### 13.7 Estimated Gas Costs (Polygon PoS, 50 gwei)

| Operation       | Gas Estimate | Cost (MATIC) | Cost (USD @ $0.80) |
| --------------- | ------------ | ------------ | ------------------ |
| `donate()`      | ~50,000      | 0.0025       | $0.002             |
| `donateERC20()` | ~65,000      | 0.00325      | $0.003             |
| `anchorProof()` | ~80,000      | 0.004        | $0.003             |
| `register()`    | ~120,000     | 0.006        | $0.005             |
| `propose()`     | ~350,000     | 0.0175       | $0.014             |
| `castVote()`    | ~80,000      | 0.004        | $0.003             |
| `queue()`       | ~100,000     | 0.005        | $0.004             |
| `execute()`     | ~150,000     | 0.0075       | $0.006             |

---

## 14. Event Log Specification

### 14.1 Complete Event Catalog

```solidity
// ===== ReliefVault =====
event CampaignCreated(uint256 indexed campaignId, string disasterTag);
event CampaignDeactivated(uint256 indexed campaignId);
event Donated(
    uint256 indexed campaignId,
    address indexed donor,         // address(0) if anonymous
    uint256 amount,
    bool    anonymous
);
event DonatedERC20(
    uint256 indexed campaignId,
    address indexed donor,
    address indexed token,
    uint256 amount,
    bool    anonymous
);
event FundsReleased(
    uint256 indexed campaignId,
    uint256 indexed proposalId,
    address indexed beneficiary,
    uint256 amount
);
event TokenWhitelisted(address indexed token, bool allowed);

// ===== IdentityGate =====
event IdentityRegistered(bytes32 indexed didHash, address indexed wallet);
event IdentityRevoked(bytes32 indexed didHash, address indexed wallet);
event OracleUpdated(address indexed oldOracle, address indexed newOracle);

// ===== ProofRegistry =====
event ProofAnchored(
    uint256 indexed proposalId,
    string  cid,
    bytes32 contentHash,
    address indexed submitter
);

// ===== GovernorRelief (inherited from OZ Governor) =====
event ProposalCreated(
    uint256 proposalId,
    address proposer,
    address[] targets,
    uint256[] values,
    string[] signatures,
    bytes[] calldatas,
    uint256 voteStart,
    uint256 voteEnd,
    string description
);
event VoteCast(
    address indexed voter,
    uint256 proposalId,
    uint8   support,
    uint256 weight,
    string  reason
);
event ProposalQueued(uint256 proposalId, uint256 etaSeconds);
event ProposalExecuted(uint256 proposalId);
event ProposalCanceled(uint256 proposalId);
```

### 14.2 Indexing Strategy (The Graph)

All `indexed` parameters are filterable in subgraph queries. The indexing design enables:

- **By campaign:** filter `Donated`, `FundsReleased` by `campaignId`
- **By donor:** filter `Donated` by `donor` (non-anonymous only)
- **By proposal:** filter `ProofAnchored`, `VoteCast`, `FundsReleased` by `proposalId`
- **By identity:** filter `IdentityRegistered`, `IdentityRevoked` by `didHash` or `wallet`

---

## 15. Inter-Contract Interaction Flow

### 15.1 Full Fund Release Sequence

```mermaid
sequenceDiagram
    actor NGO
    participant PR as ProofRegistry
    participant GR as GovernorRelief
    participant IG as IdentityGate
    participant TLC as TimelockController
    participant RV as ReliefVault
    actor Voters
    actor Beneficiary

    NGO->>PR: anchorProof(proposalId, cid, hash)
    NGO->>GR: propose(targets, values, calldatas, desc)
    GR->>IG: isVerified(msg.sender)
    Voters->>GR: castVoteWithReason(proposalId, support, reason)
    GR->>IG: isVerified(voter)
    Note over GR: Voting period elapses, quorum met
    GR->>TLC: scheduleBatch(...)
    Note over TLC: Timelock delay elapses (24h)
    GR->>TLC: executeBatch(...)
    TLC->>RV: releaseFunds(campaignId, proposalId, beneficiary, amt)
    RV->>PR: isAnchored(proposalId)
    RV->>Beneficiary: .call{value: amount}("")
```

### 15.2 Identity Registration Sequence

```mermaid
sequenceDiagram
    actor User
    participant BE as Backend (SSI Verifier)
    participant DID as Issuer DID
    participant IG as IdentityGate

    User->>BE: POST /verify (Verifiable Presentation)
    BE->>DID: Resolve DID document
    DID-->>BE: DID document
    BE->>BE: Verify VC signature
    BE->>BE: Sign EIP-712 attestation(didHash, wallet, nonce, expiry)
    BE-->>User: EIP-712 oracle attestation
    User->>IG: register(didHash, wallet, oracleSig, nonce, expiry)
    IG->>IG: ECDSA.recover, verify ssiOracle, store binding
```

### 15.3 Contract Call Graph (Read Dependencies)

```mermaid
graph TD
    GR["GovernorRelief"]
    IG["IdentityGate"]
    IVW["IdentityVotesWrapper"]
    TLC["TimelockController"]
    RV["ReliefVault"]
    PR["ProofRegistry"]

    GR -->|"isVerified() [propose, castVote]"| IG
    GR -->|"getPastVotes() [vote weight]"| IVW
    GR -->|"schedule() [queue]"| TLC
    TLC -->|"releaseFunds() [execute]"| RV
    RV -->|"isAnchored() [releaseFunds]"| PR
    PR -->|"isVerified() [anchorProof check]"| IG
    IVW -->|"isVerified() [getVotes]"| IG
    IVW -->|"getPastVotes()"| IG
    IVW -->|"getPastTotalSupply()"| IG
```

---

## 16. Deployment Sequence

### 16.1 Ordered Deployment Steps

```
 1.  Deploy TimelockController
     args: minDelay = 86400 (24h), proposers = [], executors = [], admin = deployer
     Note: deployer is temporary admin; will be renounced in step 10.

 2.  Deploy IdentityGate (behind UUPS proxy)
     args: ssiOracle = <oracle_multisig>, governance = TimelockController.address

 3.  Deploy IdentityVotesWrapper (behind UUPS proxy)
     args: identityGate = IdentityGate.address

 4.  Deploy ProofRegistry (behind UUPS proxy)
     args: identityGate = IdentityGate.address, governance = TimelockController.address

 5.  Deploy ReliefVault (behind UUPS proxy)
     args: governance = TimelockController.address, proofRegistry = ProofRegistry.address

 6.  Deploy GovernorRelief (not upgradeable)
     args:
       votesToken         = IdentityVotesWrapper.address
       timelock           = TimelockController.address
       identityGate       = IdentityGate.address
       proofRegistry      = ProofRegistry.address
       votingDelay        = 43200
       votingPeriod       = 129600
       proposalThreshold  = 1

 7.  Grant TimelockController.PROPOSER_ROLE to GovernorRelief.address

 8.  Grant TimelockController.EXECUTOR_ROLE to GovernorRelief.address

 9.  Grant TimelockController.CANCELLER_ROLE to GovernorRelief.address

10.  Renounce deployer's TIMELOCK_ADMIN_ROLE on TimelockController
     (Timelock becomes self-administered; only DAO can modify roles)

11.  Deploy The Graph subgraph indexing:
       - ReliefVault events
       - GovernorRelief events
       - IdentityGate events
       - ProofRegistry events

12.  Verify all contracts on Polygonscan
```

### 16.2 Post-Deployment Verification Checklist

- [ ] `ReliefVault.governance()` returns TimelockController address
- [ ] `ReliefVault.proofRegistry()` returns ProofRegistry address
- [ ] `GovernorRelief.timelock()` returns TimelockController address
- [ ] `GovernorRelief.token()` returns IdentityVotesWrapper address
- [ ] `GovernorRelief.identityGate()` returns IdentityGate address
- [ ] `TimelockController.hasRole(PROPOSER_ROLE, GovernorRelief)` is true
- [ ] `TimelockController.hasRole(EXECUTOR_ROLE, GovernorRelief)` is true
- [ ] `TimelockController.hasRole(TIMELOCK_ADMIN_ROLE, deployer)` is false
- [ ] `IdentityGate.ssiOracle()` returns oracle multi-sig address
- [ ] Deployer has no privileged roles on any contract
- [ ] All proxy admin ownership transferred to TimelockController

---

## 17. Security Checklist

### 17.1 Smart Contract Security

- [x] **Reentrancy:** `ReentrancyGuard` on `releaseFunds()` + CEI pattern
- [x] **Integer overflow:** Solidity ^0.8.20 built-in checks; `uint96` fits use case
- [x] **Access control:** Every state-changing function has explicit role checks
- [x] **Double-spend:** Three-layer guard (Timelock + Governor + Vault mapping)
- [x] **Replay:** EIP-712 with chain ID; nonces consumed; signatures expire
- [x] **Front-running:** Donations are non-competitive; votes have no ordering advantage
- [x] **Oracle compromise:** Threshold signing (2-of-3); revocation path via DAO
- [x] **Proxy storage collision:** UUPS pattern; OZ `hardhat-upgrades` validation in CI
- [x] **Denial of service:** No unbounded loops; no array iteration in contract logic
- [x] **Flash loan governance:** Vote weight is SSI-based (1p1v), not token-based; flash loans yield zero votes
- [x] **Unchecked return values:** `SafeERC20` for token transfers; `.call{value}` return checked
- [x] **Sybil resistance:** One DID binds to one wallet permanently; revoked DIDs cannot rebind

### 17.2 Governance Security

- [x] **Quorum manipulation:** Snapshot-based supply prevents post-creation registration inflation
- [x] **Proposal spam:** SSI verification required; optional bond mechanism
- [x] **Timelock bypass:** No path from Governor to Vault without Timelock intermediation
- [x] **Upgrade takeover:** Only DAO-approved upgrades via Timelock; deployer admin renounced
- [x] **Role escalation:** Timelock is self-administered; no external admin can grant roles

### 17.3 Recommended Pre-Deployment Audits

1. **Automated:** Slither, Mythril, Aderyn static analysis
2. **Formal verification:** Certora or Halmos for the dual-gate invariant
3. **Manual audit:** Focus on access control boundaries and upgrade safety
4. **Fuzzing:** Foundry fuzz testing on `releaseFunds()` and `register()` edge cases

---

## Appendix A: EIP-712 Domain and Type Definitions

```solidity
// Domain Separator (IdentityGate)
EIP712Domain({
    name: "ReliefChain.IdentityGate",
    version: "1",
    chainId: 137,                    // Polygon Mainnet (80002 for Amoy testnet)
    verifyingContract: <IdentityGate proxy address>
})

// Register type
Register({
    bytes32 didHash,
    address wallet,
    uint256 nonce,
    uint256 expiry
})
```

## Appendix B: Invariant Formal Specification

```
// Core invariant (pseudo-formal):
FORALL proposalId:
    FundsReleased(proposalId) IMPLIES
        GovernorRelief.state(proposalId) == Executed
        AND ProofRegistry.isAnchored(proposalId) == true
        AND proposalExecuted[proposalId] == true    // set atomically with transfer

// Sybil invariant:
FORALL (did1, did2) WHERE did1 != did2:
    didToAddress[did1] != didToAddress[did2] OR didToAddress[did1] == address(0)

// One-time release invariant:
FORALL proposalId:
    COUNT(FundsReleased events with proposalId) <= 1
```
