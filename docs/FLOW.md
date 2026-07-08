# ReliefChain — End-to-End Flow

**How disaster relief donations work, from government allocation to verified on-ground distribution.**

---

## Table of Contents

1. [Overview](#1-overview)
2. [Actors and Roles](#2-actors-and-roles)
3. [Campaign Creation Flow](#3-campaign-creation-flow)
4. [Donation Flow](#4-donation-flow)
5. [Fund Release and Distribution Flow](#5-fund-release-and-distribution-flow)
6. [Proof Verification Flow](#6-proof-verification-flow)
7. [DAO Voting Flow](#7-dao-voting-flow)
8. [End-to-End Lifecycle](#8-end-to-end-lifecycle)
9. [Who Does What](#9-who-does-what)

---

## 1. Overview

ReliefChain replaces opaque, intermediary-heavy disaster relief pipelines with a transparent, blockchain-based system where:

- Governments, NGOs, and individual donors fund disaster relief campaigns.
- Funds sit in smart-contract escrow on Polygon (not in anyone's bank account).
- Registered NGOs submit fund-release proposals backed by verifiable proof (geotagged photos, invoices, beneficiary attestations) pinned to IPFS.
- A DAO of SSI-verified stakeholders votes on every release. Funds move only when quorum approves AND proof is verified.
- Every transaction is traceable end-to-end on-chain.

**Three core invariants:**

1. No fund moves without collective approval (DAO vote with quorum).
2. No vote without verified identity (SSI credentials, one DID per wallet).
3. No claim without verifiable proof (IPFS-pinned, content-hash matched on-chain).

---

## 2. Actors and Roles

| Actor                                   | Can Do                                                                      | Cannot Do                                                   |
| --------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------- |
| **Government / Institutional Donor**    | Allocate large-scale relief funds by donating MATIC to campaigns            | Create campaigns, vote, submit proofs                       |
| **Individual Donor**                    | Donate any amount of MATIC to active campaigns                              | Create campaigns, vote (unless SSI-verified), submit proofs |
| **SSI-Verified Voter**                  | Vote on fund-release proposals (For / Against / Abstain)                    | Create campaigns, submit proofs (unless also NGO)           |
| **Registered NGO**                      | Submit fund-release proposals, upload proof bundles, anchor proofs on-chain | Create campaigns directly (must go through governance)      |
| **DAO Governance (TimelockController)** | Create campaigns, release funds, deactivate campaigns, whitelist tokens     | Act without quorum vote                                     |
| **Oracle (SSI Verifier)**               | Register and revoke DID-based identities                                    | Vote, submit proposals, handle funds                        |

---

## 3. Campaign Creation Flow

**Who creates campaigns?** Only the DAO governance (TimelockController) can create campaigns. Normal users and even NGOs cannot create campaigns directly.

**How it works:**

1. A disaster strikes (e.g., "Assam Floods 2026").
2. An SSI-verified member proposes a new campaign through the DAO governance contract.
3. The proposal includes the `createCampaign("Assam Floods 2026")` calldata targeting the DonationManager.
4. DAO members vote. If quorum is met and the proposal passes, it enters the TimelockController queue.
5. After the timelock delay (1 minute on testnet, longer in production), the proposal is executed.
6. The TimelockController calls `DonationManager.createCampaign()`, which creates the campaign on-chain.
7. The backend event listener picks up the `CampaignCreated` event and indexes it.
8. The campaign appears on the frontend for donors.

**Why governance-only?** Prevents spam campaigns and ensures only genuine disasters receive fund allocation.

---

## 4. Donation Flow

**How money comes in:**

Disasters like the Assam Floods and West Bengal Cyclones attract large-scale relief funds from:

- **Government agencies** that allocate disaster budgets by sending MATIC to the escrow contract.
- **International NGOs** that contribute pooled donor funds.
- **Individual donors** worldwide who connect their wallet and donate directly.

**Step-by-step donation process:**

1. Donor opens the Donate page and browses active campaigns.
2. Donor selects a campaign (e.g., "Assam Floods 2026").
3. Donor enters amount (preset: 10, 50, 100, 500 MATIC) or custom amount.
4. Optionally toggles "Anonymous donation" (donor address suppressed in events).
5. Clicks "Donate X MATIC" and confirms the MetaMask transaction.
6. The `DonationManager.donate()` function:
   - Verifies the campaign is active.
   - Adds the MATIC to the campaign's `totalRaised`.
   - Emits a `Donated` event.
7. Funds are now held in the smart contract escrow. Nobody can withdraw them without a DAO vote.

**Key point:** Donated funds go into escrow, not to any individual wallet. The contract is the escrow agent.

---

## 5. Fund Release and Distribution Flow

**Who distributes the money?**

Registered NGOs on the ground distribute relief. But they cannot move funds unilaterally. Here is the full flow:

1. **NGO does on-ground work** (builds shelters, distributes food, drills borewells).
2. **NGO collects evidence:**
   - Geotagged photos (GPS coordinates embedded in EXIF data).
   - Purchase invoices and receipts.
   - Beneficiary attestation documents.
   - Logistics and delivery records.
3. **NGO uploads proof bundle to IPFS** via the NGO Dashboard:
   - Files are pinned to IPFS through Pinata.
   - A keccak256 content hash is computed.
   - The proof is anchored on-chain via `ProofRegistry.anchorProof()`.
4. **NGO submits a fund-release proposal** through DAO governance:
   - Proposal describes what was done, how much to release, and to whom.
   - Proposal links to the anchored proof (proposal ID matches proof ID).
5. **DAO votes** on the proposal (see Voting Flow below).
6. **If approved:** The TimelockController executes `DonationManager.releaseFunds()`, which:
   - Checks Gate 1: Caller must be TimelockController (governance approval).
   - Checks Gate 2: Proof must be anchored AND content hash must match.
   - Transfers MATIC to the beneficiary (the NGO's operational wallet).
7. **Fund arrives** at the NGO wallet for further on-ground distribution.

---

## 6. Proof Verification Flow

**Who clicks and uploads the geotagged image for verification?**

The **NGO field workers** capture geotagged images during relief operations. The **NGO coordinator** then uploads them through the NGO Dashboard.

**Verification pipeline:**

1. NGO uploads images, invoices, and attestations via the Proof Bundle Builder (4-step wizard).
2. Files are uploaded to IPFS. The system computes a keccak256 hash of the bundle.
3. The NGO anchors the proof on-chain by calling `ProofRegistry.anchorProof(proposalId, cid, contentHash)`.
4. During voting, DAO members can verify the proof:
   - Re-fetch from IPFS using the CID.
   - Re-derive the keccak256 hash.
   - Compare with the on-chain hash (must match).
   - Extract GPS coordinates from JPEG EXIF data.
   - Detect fraud signals (hash mismatch, GPS anomalies, missing EXIF).
5. The proof verification card shows all this data to voters so they can make an informed decision.

---

## 7. DAO Voting Flow

**How voting works and who votes:**

**Who can vote?**

- Only SSI-verified members. Identity is verified via the SSI oracle (DID-based credentials).
- Each verified wallet gets voting power proportional to their registration.
- One DID maps to exactly one wallet (prevents Sybil attacks).

**Voting process:**

1. An SSI-verified member creates a proposal via `DAOGovernance.propose()`.
2. The proposal enters a voting delay period (0 blocks on testnet for quick demos).
3. During the voting period (20 blocks on testnet, approximately 40 seconds):
   - Verified members cast votes: **For**, **Against**, or **Abstain**.
   - Each voter can optionally provide a reason.
   - Voting requires signing a transaction with MetaMask.
4. After the voting period ends:
   - If quorum is met (minimum number of total votes) AND more For than Against, the proposal **succeeds**.
   - Otherwise, the proposal is **defeated**.
5. Successful proposals enter the TimelockController queue.
6. After the timelock delay, anyone can execute the proposal, which triggers the fund release.

**Quorum:** 10% of total voting power must participate. This prevents small groups from passing proposals unnoticed.

---

## 8. End-to-End Lifecycle

Here is the complete lifecycle of disaster relief funds in ReliefChain:

```
DISASTER OCCURS
      |
      v
DAO PROPOSAL: "Create Campaign: Assam Floods 2026"
      |
      v
DAO VOTES (quorum required)
      |
      v
CAMPAIGN CREATED ON-CHAIN
      |
      v
DONORS CONTRIBUTE MATIC (government, NGOs, individuals)
      |
      v
FUNDS HELD IN SMART CONTRACT ESCROW
      |
      v
NGO PERFORMS RELIEF WORK ON GROUND
      |
      v
NGO UPLOADS PROOF TO IPFS (geotagged photos, invoices, attestations)
      |
      v
NGO ANCHORS PROOF ON-CHAIN (ProofRegistry)
      |
      v
NGO SUBMITS FUND-RELEASE PROPOSAL TO DAO
      |
      v
DAO MEMBERS VERIFY PROOF AND VOTE
      |
      v
PROPOSAL PASSES (quorum + majority For)
      |
      v
TIMELOCK DELAY (safety window for emergency veto)
      |
      v
FUNDS RELEASED TO NGO via DonationManager.releaseFunds()
  - Gate 1: Governance approval (TimelockController is caller)
  - Gate 2: Proof hash match (IPFS content hash verified on-chain)
      |
      v
NGO DISTRIBUTES RELIEF TO BENEFICIARIES
      |
      v
ENTIRE TRAIL VISIBLE ON-CHAIN (donations, votes, proofs, releases)
```

---

## 9. Who Does What

| Step                    | Who                           | Action                                          | Tool/Page               |
| ----------------------- | ----------------------------- | ----------------------------------------------- | ----------------------- |
| Report disaster         | SSI-verified member           | Submit campaign creation proposal               | DAO Voting              |
| Create campaign         | DAO (automated)               | Execute approved proposal                       | Smart contract          |
| Donate funds            | Government / NGO / Individual | Send MATIC to campaign                          | Donate page             |
| Perform relief work     | NGO field workers             | Build shelters, distribute aid, drill borewells | On-ground               |
| Capture evidence        | NGO field workers             | Take geotagged photos, collect invoices         | Camera with GPS         |
| Upload proof            | NGO coordinator               | Upload bundle to IPFS and anchor on-chain       | NGO Dashboard           |
| Submit release proposal | NGO coordinator               | Create DAO proposal linking proof               | NGO Dashboard           |
| Verify proof            | DAO voters                    | Check IPFS content, GPS data, hash match        | DAO Voting (proof card) |
| Vote                    | SSI-verified members          | Cast For/Against/Abstain with reason            | DAO Voting              |
| Execute release         | Anyone (after timelock)       | Trigger fund transfer                           | Smart contract          |
| Track funds             | Public                        | View all donations, releases, proofs on-chain   | Fund Tracker            |
| Monitor for fraud       | DAO voters / public           | Check fraud signals, GPS anomalies              | Security page           |
