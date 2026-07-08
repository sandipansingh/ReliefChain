# ReliefChain — Hackathon Demo Guide

**How to test, present, and demonstrate ReliefChain to judges.**

---

## Table of Contents

1. [Quick Start](#1-quick-start)
2. [Demo Walkthrough Script](#2-demo-walkthrough-script)
3. [Testing Each Feature](#3-testing-each-feature)
4. [Adversarial Scenario Demo](#4-adversarial-scenario-demo)
5. [Evaluation Metrics](#5-evaluation-metrics)
6. [Judge Q&A Preparation](#6-judge-qa-preparation)

---

## 1. Quick Start

### Prerequisites

- Node.js 18+
- MetaMask browser extension
- Two browser profiles (to simulate different actors)

### Start the Application

```bash
# Terminal 1: Start the backend
cd backend
npm install
npm run dev

# Terminal 2: Start the frontend
cd frontend
npm install
npm run dev
```

The backend starts on `http://localhost:4000` with demo seed data pre-loaded.
The frontend runs on `http://localhost:5173` and proxies API calls to the backend.

### Demo Data

On startup, the backend automatically seeds:

- **6 disaster campaigns** (Assam Floods, West Bengal Cyclone, Bihar Drought, etc.)
- **18 donations** from multiple wallets (total ~10,800 MATIC)
- **5 governance proposals** (2 executed, 2 active, 1 pending)
- **4 IPFS proof anchors** with GPS coordinates
- **3 fund releases** linked to executed proposals
- **7 SSI-verified identities** (2 NGOs + 5 voters)

This means all pages display real-looking data immediately, no blockchain connection required.

---

## 2. Demo Walkthrough Script

### Opening (30 seconds)

> "ReliefChain is a decentralized disaster relief platform on Polygon. It solves three problems: opaque fund management, lack of accountability, and intermediary theft. Every rupee is traceable from donor to beneficiary."

### Demo Flow (5-7 minutes)

#### Step 1: Landing Page (30s)

- Show the hero section with live stats (total raised, disbursed, unique donors).
- Scroll to "Featured Campaigns" showing active disasters.
- Point out the "How It Works" section explaining the 4-step process.

#### Step 2: Donate Page (1 min)

- Click "Donate" in the nav bar.
- Show the campaign list with 6 active disasters (Assam Floods, West Bengal Cyclone, etc.).
- Select "Assam Floods 2026" and show the donation form.
- Explain: "Funds go into smart contract escrow, not to any individual. The contract holds the money."
- If wallet is connected: demonstrate entering 10 MATIC and clicking Donate (MetaMask popup).
- If no wallet: show the "Connect Wallet to Donate" button and explain the flow.

#### Step 3: DAO Voting Page (1-2 min)

- Navigate to "DAO Voting."
- Show the proposal list with different states (Active, Executed, Pending).
- Click an **Active** proposal to show the vote panel.
- Point out:
  - Vote breakdown (For / Against / Abstain) with percentages.
  - Campaign link and proposer address.
  - **Proof Verification Card** showing IPFS CID, hash match status, GPS coordinates.
- Explain: "Before voting, members verify the proof. The system re-fetches from IPFS, re-derives the hash, and checks GPS data. Only then do they vote."
- If authenticated: demonstrate casting a vote with a reason.

#### Step 4: Fund Tracker (1 min)

- Navigate to "Fund Tracker."
- Show the 4 live statistics cards (Total Raised, Disbursed, Unique Donors, Transactions).
- Switch to "Overview" tab:
  - Campaign Fund Flow chart (raised vs. disbursed per campaign).
  - Recent Donations scatter plot.
  - Campaign Balances with progress bars showing escrow amounts.
- Switch to "Donations" tab: live donation feed with amounts, donors, timestamps, tx hashes.
- Switch to "Disaster Map" tab: geolocated proofs on the map (Assam, West Bengal, Bihar, Meghalaya).
- Switch to "TX Lookup" tab: paste a transaction hash to verify any donation.
- Say: "Every donation is traceable end-to-end. You can verify any transaction on Polygonscan."

#### Step 5: NGO Dashboard (1 min)

- Navigate to "NGO Dashboard."
- Show the identity verification banner.
- Explain the Proof Bundle Builder (4-step wizard):
  1. Select proof type (geo-photos, invoices, logistics, other).
  2. Upload files (photos with GPS EXIF, receipts, attestations).
  3. Review the bundle.
  4. Anchor proof on-chain.
- Show the Release Proposal Encoder.
- Explain: "NGOs upload evidence after doing relief work. The evidence is pinned to IPFS, hash-verified on-chain, and linked to a DAO proposal."

#### Step 6: Security Demo (1-2 min)

- Navigate to "Security."
- Walk through the 6-phase Sybil attack simulation:
  1. Attacker generates 15 wallets.
  2. Fabricates DIDs and gets oracle attestations.
  3. Creates fake proof and pins to IPFS.
  4. Registers Sybil identities.
  5. Submits fraudulent proposal.
  6. Sybil bloc votes to approve.
- Show how each defense layer detects and blocks the attack.
- Show the 8-layer defense architecture.
- Say: "We demonstrate an adversarial scenario where the protocol fails and propose mitigations."

### Closing (30 seconds)

> "ReliefChain makes 100% of funds traceable from donor to beneficiary. Every vote, every proof, every release is on-chain. Our dual-gate architecture (governance + proof verification) prevents unauthorized fund extraction, and our SSI-based identity system blocks Sybil attacks."

---

## 3. Testing Each Feature

### Test Donation Flow

1. Connect MetaMask to Polygon Amoy testnet.
2. Get test MATIC from the [Polygon Faucet](https://faucet.polygon.technology).
3. Go to `/donate`, select a campaign, enter amount, and submit.
4. Confirm in MetaMask. Watch the transaction status panel.
5. Check Fund Tracker to see the donation appear.

### Test Voting Flow

1. Connect a wallet that is SSI-verified (registered in the IdentityGate).
2. Go to `/dao`, select an Active proposal.
3. Sign in with Ethereum (SIWE).
4. Cast a vote (For/Against/Abstain) with a reason.
5. Confirm in MetaMask. Watch the vote count update.

### Test Proof Upload

1. Connect an NGO-verified wallet.
2. Go to `/ngo`, use the Proof Bundle Builder.
3. Upload geotagged photos (JPEG with GPS EXIF data).
4. Complete the 4-step wizard to anchor the proof.

### Test Fund Tracker

1. Go to `/track` and verify all stats match the demo data.
2. Check the "Disaster Map" for geolocated proofs.
3. Use "TX Lookup" with a known transaction hash.

### Test Without Blockchain

The backend falls back to seed data when no blockchain is available. All pages work with demo data, charts populate, and the UI is fully functional. This is the default mode for the hackathon demo.

---

## 4. Adversarial Scenario Demo

### Mandatory: Sybil Voting Attack

Navigate to `/security` to demonstrate the interactive attack simulation.

**Attack narrative:**

1. Attacker creates 15 wallets with fabricated DIDs.
2. Gets fake oracle attestations (compromised multi-sig or corrupt VC issuer).
3. Registers all 15 as verified voters, growing the pool from 120 to 135.
4. Submits a fraudulent fund-release proposal with AI-generated geotagged photos.
5. All 15 Sybil wallets vote FOR (meeting quorum of 14).
6. If undetected: 40,000 MATIC stolen after timelock expires.

**How the protocol fails:**

- The dual-gate mechanism passes because the attacker controls both the proof (fake but correctly anchored) and the votes (Sybil wallets exceed quorum).
- The content hash matches because the attacker anchored their own fake proof.

**Proposed mitigations (implemented/planned):**

- Timelock delay for emergency vetoes (IMPLEMENTED).
- Cooldown period for newly registered identities (IMPLEMENTED in contract).
- Multi-oracle attestation quorum (PLANNED).
- Anomaly detection on voting patterns (PLANNED).
- Cross-validation of GPS data against satellite imagery (PLANNED).
- Stake slashing for fraudulent proposals (PLANNED).

### Bonus: Fake Proof Submission

On the Security page, show how the proof verification system detects:

- Hash mismatch (content changed after anchoring).
- Missing or spoofed GPS EXIF data.
- Suspiciously uniform timestamps.
- Low-resolution or AI-generated images.

---

## 5. Evaluation Metrics

### Fund Traceability

**% of funds traceable end-to-end: 100%**

Every state transition emits on-chain events:

- `CampaignCreated` with campaign ID and disaster tag.
- `Donated` with campaign ID, donor, amount, and anonymous flag.
- `ProofAnchored` with proposal ID, IPFS CID, and content hash.
- `VoteCast` with proposal ID, voter, support type, and weight.
- `FundsReleased` with campaign ID, proposal ID, beneficiary, and amount.

The Fund Tracker page aggregates all events into a real-time dashboard. Any donation can be traced from donor wallet to campaign escrow to NGO release to beneficiary.

### Resistance to Fake DAO Participants

**Defenses implemented:**

| Defense Layer           | Mechanism                                     | Status      |
| ----------------------- | --------------------------------------------- | ----------- |
| SSI Identity Gate       | One DID per wallet, oracle-verified           | Implemented |
| Registration Cooldown   | New identities cannot vote immediately        | Implemented |
| Minimum Quorum          | 10% participation required                    | Implemented |
| Timelock Delay          | 24-hour window for emergency veto             | Implemented |
| Proof Hash Verification | Content hash must match on-chain record       | Implemented |
| GPS EXIF Extraction     | Automatic coordinate extraction from photos   | Implemented |
| Fraud Signal Detection  | Hash mismatch, missing EXIF, GPS anomalies    | Implemented |
| Interactive Attack Demo | Live Sybil attack simulation on Security page | Implemented |

---

## 6. Judge Q&A Preparation

### "How are campaigns created?"

> Campaigns can only be created through DAO governance. A verified member proposes a `createCampaign()` action. The DAO votes. If it passes quorum, the TimelockController creates the campaign on-chain. This prevents spam and ensures only genuine disasters get campaigns.

### "How does government money enter the system?"

> Government agencies or institutional donors connect their wallet and donate MATIC to specific campaigns, just like individual donors. The funds go into the smart contract escrow. No one can extract them without a DAO vote. This is equivalent to a government depositing relief funds into a transparent, auditable escrow account.

### "Who distributes the money?"

> Registered NGOs on the ground. They perform relief work first, then collect verifiable evidence (geotagged photos, invoices, attestations). They upload proof to IPFS, anchor it on-chain, and submit a fund-release proposal. The DAO votes on the proposal. Only after approval AND proof verification do funds transfer to the NGO.

### "What if an NGO submits fake proofs?"

> The proof verification system re-fetches content from IPFS, re-derives the keccak256 hash, and compares it with the on-chain record. GPS coordinates are extracted from JPEG EXIF data. DAO voters see all this data before voting. If the proof looks suspicious (wrong GPS, hash mismatch, missing EXIF), voters reject the proposal.

### "What about Sybil attacks?"

> We demonstrate this on the Security page. Our SSI-based identity system requires oracle-verified DIDs. One DID maps to one wallet. Even if an attacker compromises the oracle, our defenses include: timelock delay for vetoes, registration cooldowns, quorum requirements, and planned multi-oracle attestation.

### "What Layer-2 benefits do you get from Polygon?"

> Polygon PoS provides sub-cent gas costs (~$0.005 per transaction), 2-second block times for responsive voting, and Ethereum security for final settlement. This makes micro-donations (10 MATIC) economically viable and enables fast governance cycles for emergency response.

### "What's your gas cost analysis?"

> Key operations on Polygon Amoy:
>
> - Donate: ~50,000 gas (~$0.003)
> - Cast Vote: ~80,000 gas (~$0.005)
> - Anchor Proof: ~100,000 gas (~$0.006)
> - Create Campaign: ~120,000 gas (~$0.007)
> - Release Funds: ~150,000 gas (~$0.009)
>
> Total cost for a complete campaign lifecycle (create + 100 donations + proof + 20 votes + release): approximately $0.60.

### "How do you handle smart contract upgrades?"

> All core contracts use UUPS proxy pattern. Upgrades can only be executed through the TimelockController (DAO governance). This prevents unilateral changes while allowing bug fixes and improvements.
