# ReliefChain — Technical Architecture

**Decentralized Disaster Relief Fund Management System**
**Target Region:** Eastern India (Assam, West Bengal)
**Network:** Polygon PoS (Layer 2)

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [High-Level Architecture](#2-high-level-architecture)
3. [Smart Contract Structure](#3-smart-contract-structure)
4. [DAO Governance Mechanism](#4-dao-governance-mechanism)
5. [SSI-Based Identity Verification](#5-ssi-based-identity-verification)
6. [Proof Verification Pipeline](#6-proof-verification-pipeline)
7. [IPFS Integration](#7-ipfs-integration)
8. [Data Flow Between Components](#8-data-flow-between-components)
9. [On-Chain vs Off-Chain Logic Separation](#9-on-chain-vs-off-chain-logic-separation)
10. [Gas Optimization Strategy](#10-gas-optimization-strategy)
11. [Attack Surface Analysis](#11-attack-surface-analysis)
12. [Deployment Topology](#12-deployment-topology)

---

## 1. System Overview

ReliefChain replaces opaque, intermediary-heavy relief fund pipelines with a protocol where:

- Donors lock funds in escrow smart contracts on Polygon.
- Registered NGOs submit fund-release proposals backed by verifiable proof (geotagged photos, invoices, beneficiary attestations) pinned to IPFS.
- A DAO of SSI-verified stakeholders votes on proposals; funds release only on quorum approval.
- Every state transition (donation, proposal, vote, release) emits on-chain events, producing a fully auditable trail.

The system is designed around three invariants:

1. **No fund moves without collective approval** — escrow releases are gated by governance.
2. **No vote without verified identity** — Sybil resistance via SSI credentials.
3. **No claim without verifiable proof** — IPFS-pinned evidence is immutable and content-addressed.

---

## 2. High-Level Architecture

```mermaid
graph TB
    subgraph CL["CLIENT LAYER"]
        UI["React + Tailwind UI"]
        MM["MetaMask / WalletConnect"]
        BE["Backend Express"]
        EJ["ethers.js Provider"]
    end

    subgraph ML["MIDDLEWARE LAYER"]
        TG["The Graph Subgraph Indexer"]
        IPFSN["IPFS Node (Pinata / Infura)"]
        SSIV["SSI Verifier (DID Resolution + VC Validation)"]
    end

    subgraph PL["PROTOCOL LAYER — Polygon PoS"]
        RV["ReliefVault (Escrow)"]
        GR["GovernorRelief (DAO Logic)"]
        IG["IdentityGate (SSI Registry + Sybil Check)"]
        TLC["TimelockController (Delayed Execution)"]
        PR["ProofRegistry (CID Anchoring)"]
    end

    UI <-->|"REST / GraphQL"| BE
    UI <-->|"EIP-712 Signed Txns"| MM
    MM --- EJ

    BE -->|"IPFS pinning"| IPFSN
    BE -->|"off-chain indexing"| TG
    BE --- SSIV

    EJ -->|"on-chain transactions"| PL

    TG -.->|"indexes events"| RV
    TG -.->|"indexes events"| GR
    TG -.->|"indexes events"| PR
    SSIV -.->|"attests identity"| IG

    GR -->|"reads"| IG
    GR -->|"queues via"| TLC
    TLC -->|"releaseFunds"| RV
    GR -->|"reads proof CID"| PR
    RV -.-> PR
```

**Component Responsibilities:**

| Component                | Role                                                                                                     |
| ------------------------ | -------------------------------------------------------------------------------------------------------- |
| **React UI**             | Donor/NGO/Voter dashboards, proposal creation, voting interface                                          |
| **Express Backend**      | Off-chain API: IPFS pinning, SSI credential verification, The Graph query proxy, relay meta-transactions |
| **ethers.js Provider**   | Direct wallet-to-contract interaction for donations, votes, claims                                       |
| **The Graph Subgraph**   | Indexes on-chain events (Donated, ProposalCreated, VoteCast, FundsReleased) for fast querying            |
| **IPFS (Pinata/Infura)** | Stores proof artifacts; CIDs anchored on-chain in ProofRegistry                                          |
| **SSI Verifier**         | Validates Verifiable Credentials against issuer DIDs before allowing voter registration                  |
| **ReliefVault**          | Escrow: holds MATIC/ERC-20, releases only via Timelock after governance approval                         |
| **GovernorRelief**       | OpenZeppelin Governor fork: proposal lifecycle, voting, execution                                        |
| **IdentityGate**         | On-chain registry mapping DID hashes to addresses; enforces one-address-per-identity                     |
| **TimelockController**   | Enforces delay between vote passage and fund disbursement (safety window for challenges)                 |
| **ProofRegistry**        | Maps proposal IDs to IPFS CIDs; immutable once anchored                                                  |

---

## 3. Smart Contract Structure

### 3.1 Contract Dependency Graph

```mermaid
graph TB
    TLC["TimelockController (OZ Governance)"]
    GR["GovernorRelief"]
    IG["IdentityGate"]
    RV["ReliefVault (Escrow)"]
    PR["ProofRegistry"]

    TLC -->|"executes"| GR
    GR -->|"reads"| IG
    GR -->|"calls"| RV
    GR --> PR
    RV --> PR
```

### 3.2 ReliefVault (Escrow)

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract ReliefVault is ReentrancyGuard {
    using SafeERC20 for IERC20;

    // --- State ---
    address public governance;           // GovernorRelief via Timelock
    uint256 public totalDonations;
    mapping(uint256 => Campaign) public campaigns;

    struct Campaign {
        string  disasterTag;             // e.g. "ASSAM_FLOOD_2026"
        uint256 totalRaised;
        uint256 totalDisbursed;
        bool    active;
    }

    // --- Events ---
    event Donated(
        uint256 indexed campaignId,
        address indexed donor,
        uint256 amount,
        bool    anonymous
    );
    event FundsReleased(
        uint256 indexed campaignId,
        uint256 indexed proposalId,
        address indexed beneficiary,
        uint256 amount
    );

    // --- Core ---
    function donate(uint256 campaignId, bool anonymous)
        external payable
    {
        require(campaigns[campaignId].active, "Campaign inactive");
        campaigns[campaignId].totalRaised += msg.value;
        totalDonations += msg.value;
        emit Donated(
            campaignId,
            anonymous ? address(0) : msg.sender,
            msg.value,
            anonymous
        );
    }

    function releaseFunds(
        uint256 campaignId,
        uint256 proposalId,
        address payable beneficiary,
        uint256 amount
    ) external nonReentrant {
        require(msg.sender == governance, "Only governance");
        Campaign storage c = campaigns[campaignId];
        require(c.totalRaised - c.totalDisbursed >= amount, "Insufficient");
        c.totalDisbursed += amount;
        (bool ok, ) = beneficiary.call{value: amount}("");
        require(ok, "Transfer failed");
        emit FundsReleased(campaignId, proposalId, beneficiary, amount);
    }
}
```

**Key Design Decisions:**

- `anonymous` flag: when `true`, the `Donated` event logs `address(0)` as donor, providing plausible deniability on the event level. The transaction itself is visible on-chain (inherent limitation); for stronger privacy, donors route through a Tornado-Cash-style commitment scheme or use a relayer (see Section 9).
- `releaseFunds` is callable only by the `governance` address (TimelockController), which in turn is only triggered by passed GovernorRelief proposals.
- ReentrancyGuard on release prevents reentrancy during native MATIC transfers.

### 3.3 GovernorRelief (DAO)

Extends OpenZeppelin's `Governor`, `GovernorSettings`, `GovernorCountingSimple`, `GovernorVotes`, `GovernorTimelockControl`:

```solidity
contract GovernorRelief is
    Governor,
    GovernorSettings,
    GovernorCountingSimple,
    GovernorVotes,
    GovernorTimelockControl
{
    IIdentityGate public identityGate;

    function propose(
        address[] memory targets,
        uint256[] memory values,
        bytes[]   memory calldatas,
        string    memory description  // includes IPFS CID of proof bundle
    ) public override returns (uint256) {
        require(
            identityGate.isVerified(msg.sender),
            "Proposer not SSI-verified"
        );
        return super.propose(targets, values, calldatas, description);
    }

    function _castVote(/* ... */) internal override {
        require(
            identityGate.isVerified(msg.sender),
            "Voter not SSI-verified"
        );
        super._castVote(/* ... */);
    }
}
```

### 3.4 IdentityGate

```solidity
contract IdentityGate {
    // keccak256(DID) => registered address
    mapping(bytes32 => address) public didToAddress;
    // address => verified
    mapping(address => bool)    public isVerified;

    address public ssiOracle; // backend verifier with signing authority

    function register(
        bytes32 didHash,
        address wallet,
        bytes calldata oracleSignature  // EIP-712 signed by ssiOracle
    ) external {
        require(didToAddress[didHash] == address(0), "DID already bound");
        require(!isVerified[wallet], "Wallet already verified");
        // Verify oracle signature over (didHash, wallet, chainId)
        require(_verifySignature(didHash, wallet, oracleSignature), "Bad sig");
        didToAddress[didHash] = wallet;
        isVerified[wallet] = true;
    }
}
```

### 3.5 ProofRegistry

```solidity
contract ProofRegistry {
    struct ProofBundle {
        string  ipfsCid;          // e.g. "bafybeif..."
        bytes32 contentHash;      // keccak256 of the proof bundle bytes
        uint48  timestamp;
        address submitter;
    }

    // proposalId => ProofBundle
    mapping(uint256 => ProofBundle) public proofs;

    event ProofAnchored(uint256 indexed proposalId, string cid, bytes32 contentHash);

    function anchorProof(
        uint256 proposalId,
        string calldata cid,
        bytes32 contentHash
    ) external {
        require(proofs[proposalId].timestamp == 0, "Already anchored");
        proofs[proposalId] = ProofBundle(cid, contentHash, uint48(block.timestamp), msg.sender);
        emit ProofAnchored(proposalId, cid, contentHash);
    }
}
```

### 3.6 Upgrade Strategy

All contracts deploy behind `TransparentUpgradeableProxy` (OZ) with a multisig-controlled `ProxyAdmin`. The Timelock is the proxy admin owner, so upgrades themselves require DAO approval.

---

## 4. DAO Governance Mechanism

### 4.1 Governance Parameters

| Parameter              | Value                          | Rationale                               |
| ---------------------- | ------------------------------ | --------------------------------------- |
| **Voting Delay**       | 1 day (~43,200 Polygon blocks) | Gives stakeholders time to review proof |
| **Voting Period**      | 3 days (~129,600 blocks)       | Sufficient for distributed voters       |
| **Proposal Threshold** | 1 token (or SSI-verified)      | Low barrier; SSI prevents spam          |
| **Quorum**             | 10% of total voting power      | Prevents minority capture               |
| **Timelock Delay**     | 24 hours                       | Safety window for challenge/veto        |
| **Vote Weight**        | 1 person = 1 vote (SSI-gated)  | Prevents plutocratic capture            |

### 4.2 Proposal Lifecycle

```mermaid
stateDiagram-v2
    direction TB
    [*] --> Pending : NGO submits proposal
    Pending --> Active : Voting Delay — 1 day
    Active --> Defeated : No quorum or majority No
    Active --> Succeeded : Quorum met and majority Yes
    Active --> Expired : Voting period elapsed
    Succeeded --> Queued : Queue in Timelock
    Queued --> Executed : Timelock Delay — 24 hours
    Executed --> [*] : Funds released
    Defeated --> [*]
    Expired --> [*]
```

### 4.3 Vote Weight Model

Rather than token-weighted (plutocratic) voting, ReliefChain uses **identity-weighted voting**:

- Every SSI-verified address gets exactly 1 vote.
- Implemented via a custom `IVotes`-compatible wrapper around IdentityGate:
  - `getVotes(address)` returns `1` if `identityGate.isVerified(address)`, else `0`.
  - `getPastVotes(address, blockNumber)` queries a checkpoint mapping.
- This makes vote-buying economically irrational; you cannot accumulate votes by acquiring tokens.

### 4.4 Proposal Description Standard

Each proposal description follows a structured format:

```
# Fund Release: [Title]

## Campaign: [campaign_id]
## Amount: [amount] MATIC
## Beneficiary: [0x...]
## Proof CID: ipfs://[bafybeif...]
## Summary: [plain-text description of utilization]
```

The frontend parses this to render structured cards. The CID allows voters to fetch and review proof from IPFS before voting.

---

## 5. SSI-Based Identity Verification

### 5.1 Architecture

```mermaid
sequenceDiagram
    participant U as User (Holder)
    participant B as ReliefChain Backend (Verifier)
    participant I as Trusted Issuer (Govt / NGO)
    participant C as IdentityGate (On-chain)

    U->>I: 1. Request VC
    I-->>U: 2. Issue VC (signed)
    U->>B: 3. Present VP
    B->>I: 4. Resolve Issuer DID, verify sig
    B->>B: 5. Sign EIP-712 attestation
    B-->>U: 6. Return attestation
    U->>C: 7. Call IdentityGate.register()
```

### 5.2 Credential Schema

Verifiable Credential (W3C VC Data Model 2.0):

```json
{
  "@context": [
    "https://www.w3.org/ns/credentials/v2",
    "https://reliefchain.org/contexts/identity/v1"
  ],
  "type": ["VerifiableCredential", "ReliefChainIdentity"],
  "issuer": "did:web:ngo-registry.gov.in",
  "credentialSubject": {
    "id": "did:key:z6Mkf5rGMoatrSj1...",
    "role": "voter",
    "region": "assam",
    "verificationLevel": "aadhaar-linked"
  },
  "proof": {
    "type": "Ed25519Signature2020",
    "verificationMethod": "did:web:ngo-registry.gov.in#key-1"
  }
}
```

### 5.3 Sybil Resistance Guarantees

| Attack Vector                | Mitigation                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------- |
| One person, multiple wallets | DID hash is unique per identity; one DID maps to one wallet on-chain               |
| Fake credential issuance     | Only pre-approved issuer DIDs are accepted; issuer registry is DAO-governed        |
| Credential replay            | Nonce in EIP-712 attestation; wallet binding prevents reuse with different address |
| Stolen credentials           | Revocation list checked during verification; credential expiry enforced            |
| Oracle compromise            | Multi-sig oracle key or threshold signature (2-of-3 verifier nodes)                |

### 5.4 DID Methods Supported

- `did:key` — self-sovereign, no external resolution infrastructure needed.
- `did:web` — for institutional issuers (government, established NGOs); resolves via HTTPS.
- `did:polygon` — optional; DID anchored on Polygon for full on-chain resolution.

---

## 6. Proof Verification Pipeline

### 6.1 Pipeline Stages

```mermaid
flowchart TD
    A([NGO uploads proof artifacts])
    S1["Stage 1 — Client-Side Validation"]
    S1D["File type check · EXIF extraction (GPS, timestamp) · 10MB size limit · SHA-256 hash"]
    S2["Stage 2 — Backend Processing"]
    S2D["Re-hash server-side · Bundle to CAR file · Pin to IPFS · Compute keccak256 anchor hash"]
    S3["Stage 3 — On-Chain Anchoring"]
    S3D["ProofRegistry.anchorProof(proposalId, cid, hash) · Emit ProofAnchored · Immutable once written"]
    S4["Stage 4 — Voter Verification (human-in-the-loop)"]
    S4D["Fetch CID from IPFS · Render proof bundle · Inspect evidence · Cast vote"]

    A --> S1 --> S1D --> S2 --> S2D --> S3 --> S3D --> S4 --> S4D
```

### 6.2 Proof Bundle Schema

```json
{
  "version": "1.0",
  "proposalId": 42,
  "campaignId": 7,
  "ngoAddress": "0x...",
  "artifacts": [
    {
      "type": "geotagged_photo",
      "filename": "distribution_site_1.jpg",
      "sha256": "a1b2c3...",
      "metadata": {
        "lat": 26.1445,
        "lng": 91.7362,
        "capturedAt": "2026-03-28T10:30:00Z"
      }
    },
    {
      "type": "invoice",
      "filename": "supplies_invoice.pdf",
      "sha256": "d4e5f6..."
    },
    {
      "type": "beneficiary_attestation",
      "filename": "attestation_batch_1.json",
      "sha256": "g7h8i9...",
      "beneficiaryCount": 150
    }
  ],
  "summary": "Distributed 500 relief kits in Barpeta district.",
  "totalAmount": "5000000000000000000000"
}
```

### 6.3 Integrity Guarantee

The pipeline guarantees tamper-evidence through a two-layer binding:

1. **IPFS CID** (content-addressed): changing any byte in the proof bundle produces a different CID.
2. **On-chain keccak256 hash**: independently verifiable; anyone can fetch the CID content, hash it, and compare against the on-chain value.

If an NGO attempts to alter proof after anchoring, the CID would change but the on-chain record points to the original CID. The keccak256 hash provides a second independent check.

---

## 7. IPFS Integration

### 7.1 Architecture

```mermaid
flowchart LR
    FE["Frontend (upload)"]
    BE["Express Backend"]
    PA["Pinata API (Pin Service)"]
    IN["IPFS Network (DHT Routing)"]
    GW["IPFS Gateway (read access)"]

    FE -->|"REST"| BE
    BE -->|"HTTP"| PA
    PA --> IN
    BE -.->|"CID returned"| IN
    IN --> GW
```

### 7.2 Pinning Strategy

| Concern                | Approach                                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **Persistence**        | Dual-pin: Pinata (primary) + Infura IPFS (backup). CIDs are pinned to both services.                                |
| **Availability**       | Public IPFS gateway as fallback read path; dedicated gateway for voters.                                            |
| **Cost**               | Free tiers support up to 1GB (Pinata) and 5GB (Infura); sufficient for hackathon. Production: budget $50-100/month. |
| **Garbage Collection** | Proof bundles are pinned indefinitely (relief records must be permanent). Campaign metadata refreshed quarterly.    |

### 7.3 Integration with Smart Contracts

- CIDs are stored as `string` in ProofRegistry (variable-length; Solidity `string` is appropriate for CIDv1 base32 encoding which is 59 chars).
- The backend returns the CID to the frontend; the frontend includes it in the `GovernorRelief.propose()` description and calls `ProofRegistry.anchorProof()`.
- Voters resolve CIDs via `https://gateway.pinata.cloud/ipfs/{cid}` or a local IPFS node.

---

## 8. Data Flow Between Components

### 8.1 Donation Flow

```mermaid
flowchart TD
    D["Donor (MetaMask)"]
    RV["ReliefVault"]
    TG["The Graph Subgraph"]
    FD["Frontend Dashboard"]

    D -->|"1. donate(campaignId, anonymous=true) + value"| RV
    RV -->|"2. Emit Donated(campaignId, address(0), amount, true)"| TG
    TG -->|"3. Index event, update campaign totals"| FD
    FD -. "Shows real-time donation total, anonymized donor list" .- FD
```

### 8.2 Fund Release Flow (Full Lifecycle)

```mermaid
sequenceDiagram
    participant NGO
    participant BE as Backend
    participant IPFS
    participant BC as Blockchain
    participant Voters
    participant FE as Frontend
    participant TL as Timelock

    NGO->>BE: 1. Upload proof files
    BE->>IPFS: 2. Bundle & pin
    IPFS-->>BE: 3. Return CID
    BE-->>NGO: 4. CID + metadata
    NGO->>BC: 5. anchorProof(proposalId, cid, hash)
    NGO->>BC: 6. propose(targets, values, calldatas, description_with_cid)

    Voters->>FE: 7. View proposal
    FE->>IPFS: 8. Fetch proof
    IPFS-->>FE: 9. Proof bundle
    FE-->>Voters: 10. Review proof
    Voters->>BC: 11. castVote(proposalId, support)

    TL->>BC: 12. Queue execution (after quorum + voting period)
    TL->>BC: 13. Execute releaseFunds(campaignId, proposalId, ngo, amt) after timelock delay
```

### 8.3 SSI Registration Flow

```mermaid
sequenceDiagram
    participant U as User
    participant W as Wallet
    participant B as Backend (SSI Verifier)
    participant IG as IdentityGate

    U->>B: 1. Present VP
    B->>B: 2. Verify VC sigs
    B->>B: 3. Resolve issuer DID
    B->>B: 4. Check revocation
    B->>B: 5. EIP-712 sign (didHash, wallet)
    B-->>U: 6. Attestation
    U->>W: 7. register(didHash, wallet, oracleSig)
    W->>IG: register(didHash, wallet, oracleSig)
    IG->>IG: 8. Verify sig, store mapping
```

---

## 9. On-Chain vs Off-Chain Logic Separation

### 9.1 Decision Matrix

| Concern                    | On-Chain | Off-Chain       | Rationale                                                         |
| -------------------------- | -------- | --------------- | ----------------------------------------------------------------- |
| Fund custody               | Yes      | —               | Trustless escrow; no custodian                                    |
| Fund release authorization | Yes      | —               | Governance-gated; immutable rules                                 |
| Vote counting              | Yes      | —               | Tamper-proof tallying                                             |
| Vote weight (SSI check)    | Yes      | —               | Must be enforceable at consensus level                            |
| DID-to-address binding     | Yes      | —               | One-time anchor; prevents rebinding                               |
| Proof CID + hash anchoring | Yes      | —               | Immutable reference to evidence                                   |
| Proposal metadata          | Partial  | Yes             | Description hash on-chain; full text off-chain (The Graph / IPFS) |
| Proof file storage         | —        | Yes (IPFS)      | Too large for on-chain; CID is sufficient anchor                  |
| VC verification logic      | —        | Yes             | Complex cryptography; not gas-efficient on-chain                  |
| DID resolution             | —        | Yes             | Requires HTTP/network calls                                       |
| File upload / bundling     | —        | Yes             | I/O-bound; not contract-suitable                                  |
| Dashboard queries          | —        | Yes (The Graph) | Contracts are not queryable databases                             |
| Notification / alerting    | —        | Yes             | Push notifications, email, Telegram bots                          |
| Meta-transaction relay     | —        | Yes             | Gas abstraction for donors unfamiliar with crypto                 |

### 9.2 Anonymous Donation Enhancement

For donors requiring stronger anonymity than the `address(0)` event trick:

```mermaid
sequenceDiagram
    participant D as Donor
    participant R as Relayer Service
    participant RV as ReliefVault

    D->>R: 1. Sign meta-tx off-chain (EIP-2771 compatible)
    R->>RV: 2. Submit tx from relayer's address
    Note over RV: On-chain msg.sender = relayer, not donor
```

Using EIP-2771 (trusted forwarder pattern), the ReliefVault can accept meta-transactions. The donor signs the intent off-chain; the relayer submits and pays gas. On-chain, only the relayer address is visible. The trusted forwarder extracts the original sender for accounting purposes (if needed) but can be configured to suppress it for anonymous donations.

---

## 10. Gas Optimization Strategy

### 10.1 Polygon-Specific Advantages

Polygon PoS block gas limit is ~30M. Average gas price: 30-50 gwei (MATIC). A donation transaction costs approximately 50,000 gas = ~0.0025 MATIC ($0.002 at $0.80/MATIC). This makes gas a minor concern, but optimization remains important for contract deployment costs and complex governance operations.

### 10.2 Optimization Techniques

| Technique                    | Application                                                                                                                        | Savings                              |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| **Storage packing**          | `Campaign` struct: pack `uint96 totalRaised`, `uint96 totalDisbursed`, `bool active`, `uint48 createdAt` into 2 slots instead of 4 | ~40% storage cost                    |
| **Events over storage**      | Donation history is emitted as events, not stored in mappings. The Graph indexes events off-chain.                                 | ~20,000 gas per donation (no SSTORE) |
| **Immutable variables**      | `governance` address set at construction as `immutable`                                                                            | 3 gas per read vs 2,100 (SLOAD)      |
| **Batch operations**         | `batchDonate()` for multiple campaigns in one tx                                                                                   | Amortizes 21,000 base gas            |
| **calldata over memory**     | Function params use `calldata` where possible                                                                                      | ~60 gas per 32-byte param            |
| **Short-circuit requires**   | Place cheapest `require` checks first                                                                                              | Early revert saves gas               |
| **Minimal proxy (EIP-1167)** | Deploy new campaigns as clones of a ReliefVault implementation                                                                     | ~$0.01 per deployment vs ~$5         |
| **Tight variable types**     | `uint48` for timestamps, `uint96` for amounts (sufficient for 7.9 \* 10^28 wei = 79 billion MATIC)                                 | Slot packing                         |

### 10.3 Governance Gas Consideration

OpenZeppelin Governor's `propose()` is gas-heavy (~300k-500k gas). On Polygon at 50 gwei:

- propose: ~0.025 MATIC ($0.02)
- castVote: ~0.005 MATIC ($0.004)
- execute: ~0.015 MATIC ($0.012)

These are negligible. If gas spikes, EIP-2771 meta-transactions can abstract gas from voters entirely, with the DAO treasury covering relay costs.

---

## 11. Attack Surface Analysis

### 11.1 Threat Model

```mermaid
flowchart LR
    subgraph SC["Smart Contract Vulnerabilities"]
        sc1[Reentrancy]
        sc2[Overflow]
        sc3[Access control]
        sc4[Front-running]
        sc5[Proxy storage collision]
    end

    subgraph GA["Governance Attacks"]
        ga1[Flash loan governance]
        ga2[Proposal spam]
        ga3[Vote buying]
        ga4[Quorum manipulation]
    end

    subgraph IA["Identity Layer Attacks"]
        ia1[Sybil via fake credentials]
        ia2[Oracle key compromise]
        ia3[Credential replay]
    end

    subgraph OI["Off-Chain Infrastructure"]
        oi1[IPFS gateway manipulation]
        oi2[Backend compromise]
        oi3[Subgraph poisoning]
    end
```

### 11.2 Detailed Threat Analysis

| #   | Attack                                       | Severity | Mitigation                                                                                                                                                           |
| --- | -------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Reentrancy on fund release**               | Critical | `ReentrancyGuard` on `releaseFunds()`; checks-effects-interactions pattern (update `totalDisbursed` before transfer)                                                 |
| 2   | **Flash-loan governance attack**             | High     | Voting power is SSI-based (1 person = 1 vote), not token-based. Flash loans cannot inflate vote count. Voting delay prevents same-block proposal + vote.             |
| 3   | **Sybil voting via fake credentials**        | High     | Restricted issuer registry (only DAO-approved issuers). DID hash uniqueness enforced on-chain. Revocation checking at verification time.                             |
| 4   | **SSI oracle key compromise**                | High     | Threshold signature scheme (2-of-3 oracle nodes). Key rotation via DAO proposal. Rate limiting on registrations.                                                     |
| 5   | **Proposal spam / griefing**                 | Medium   | SSI-verification required to propose. Optional: require small MATIC bond (refunded on non-malicious proposals).                                                      |
| 6   | **Front-running donations**                  | Low      | Donations are non-competitive; front-running has no advantage. If incentivized (e.g., matching), use commit-reveal scheme.                                           |
| 7   | **IPFS proof manipulation**                  | Medium   | CID is content-addressed (immutable). On-chain keccak256 hash provides secondary verification. Dual-pinning ensures availability.                                    |
| 8   | **Backend compromise (centralization risk)** | Medium   | Backend only performs pinning and VC verification (read-path operations). All fund movements require on-chain governance. Backend cannot unilaterally release funds. |
| 9   | **Proxy storage collision on upgrade**       | Medium   | OpenZeppelin `TransparentUpgradeableProxy` with unstructured storage pattern. Upgrades require DAO approval via Timelock. Storage layout locking in CI.              |
| 10  | **Subgraph data poisoning**                  | Low      | Subgraph only indexes verified on-chain events. Frontend validates data against direct RPC calls for critical actions (vote tallies, fund balances).                 |
| 11  | **MetaMask phishing**                        | Medium   | Frontend enforces contract address whitelisting. Transaction simulation shown in UI before signing. Domain-bound sessions.                                           |
| 12  | **Integer overflow**                         | Low      | Solidity ^0.8.20 has built-in overflow checks. `SafeERC20` for token interactions.                                                                                   |

### 11.3 Security Assumptions

1. Polygon PoS consensus is honest (>2/3 validators are non-malicious).
2. At least 1-of-3 SSI oracle nodes is honest.
3. IPFS content availability is maintained via pinning services (not guaranteed by protocol alone).
4. Trusted issuers (government agencies, established NGOs) do not collude to issue fake credentials en masse.

---

## 12. Deployment Topology

### 12.1 Infrastructure

```mermaid
flowchart TB
    subgraph VN["Vercel / Netlify"]
        SPA["React SPA + Tailwind"]
    end

    subgraph RR["Railway / Render"]
        API["Express API"]
    end

    subgraph PG["Polygon PoS (Mainnet / Amoy Testnet)"]
        CHAIN[["Smart Contracts"]]
    end

    SPA --> API
    API --> PINATA["Pinata IPFS Pinning"]
    API --> TGS["The Graph Studio"]
    API --> RPC["Alchemy / Infura RPC Node"]
    RPC --> CHAIN
```

### 12.2 Contract Deployment Order

```
1. Deploy TimelockController(minDelay=24h, proposers=[], executors=[])
2. Deploy IdentityGate(ssiOracle=<oracle_multisig>)
3. Deploy IdentityVotesWrapper(identityGate)
4. Deploy ReliefVault(governance=Timelock.address)
5. Deploy ProofRegistry()
6. Deploy GovernorRelief(
     token=IdentityVotesWrapper,
     timelock=TimelockController,
     identityGate=IdentityGate,
     votingDelay=43200,
     votingPeriod=129600,
     quorum=10
   )
7. Grant TimelockController.PROPOSER_ROLE to GovernorRelief
8. Grant TimelockController.EXECUTOR_ROLE to GovernorRelief
9. Deploy The Graph subgraph indexing all contracts
```

### 12.3 Environment Configuration

```
# .env (backend)
POLYGON_RPC_URL=https://polygon-mainnet.g.alchemy.com/v2/<key>
PINATA_API_KEY=<key>
PINATA_SECRET=<secret>
SSI_ORACLE_PRIVATE_KEY=<key>         # stored in KMS, not .env in production
THE_GRAPH_API_URL=https://api.thegraph.com/subgraphs/name/reliefchain/core
RELIEF_VAULT_ADDRESS=0x...
GOVERNOR_ADDRESS=0x...
IDENTITY_GATE_ADDRESS=0x...
PROOF_REGISTRY_ADDRESS=0x...
```

---

## Appendix A: Technology Stack Summary

| Layer           | Technology                          | Purpose                                       |
| --------------- | ----------------------------------- | --------------------------------------------- |
| Frontend        | React 18 + Tailwind CSS             | Responsive donor/NGO/voter dashboards         |
| Wallet          | MetaMask + WalletConnect            | Transaction signing and account management    |
| Client SDK      | ethers.js v6                        | Contract interaction, event parsing           |
| Backend         | Node.js + Express                   | REST API, IPFS pinning, SSI verification      |
| Blockchain      | Polygon PoS                         | Low-cost L2 execution layer                   |
| Smart Contracts | Solidity ^0.8.20 + OpenZeppelin 5.x | Escrow, governance, identity, proof anchoring |
| Indexer         | The Graph                           | Event indexing and GraphQL query API          |
| Storage         | IPFS (Pinata + Infura)              | Proof artifact storage                        |
| Identity        | W3C VC/VP + did:key/did:web         | Sybil-resistant voter verification            |
| Testing         | Hardhat + Chai                      | Contract unit/integration tests               |
| Deployment      | Hardhat Ignition                    | Deterministic contract deployments            |

## Appendix B: Key Design Trade-offs

| Decision                                    | Alternative Considered                | Rationale for Choice                                                                                          |
| ------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| SSI-based 1p1v over token-weighted voting   | ERC-20 governance tokens              | Prevents plutocratic capture; relief governance should be democratic, not financial                           |
| Polygon PoS over zkEVM                      | Polygon zkEVM                         | PoS has mature tooling, lower latency, and sufficient security for this use case                              |
| IPFS over Arweave                           | Arweave permanent storage             | IPFS is free to pin (hackathon budget); Arweave costs per-byte. Migrate to Arweave for production permanence. |
| Timelock delay over instant execution       | No timelock                           | 24h delay allows community to detect and challenge malicious proposals before execution                       |
| Off-chain VC verification over on-chain ZKP | ZK-SNARK proof of credential validity | ZKP adds complexity; oracle-signed attestation is simpler and sufficient given the trust model                |
| OpenZeppelin Governor over custom voting    | Custom governance contract            | Battle-tested, audited, composable. No need to reinvent.                                                      |
