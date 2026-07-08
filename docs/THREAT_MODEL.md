# ReliefChain — Formal Threat Model

**Document Type:** Security Audit Report — Threat Model
**System Under Review:** ReliefChain Decentralized Disaster Relief Platform
**Network:** Polygon PoS (Layer 2)
**Date:** April 4, 2026
**Classification:** Confidential — For Internal Review

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [System Overview](#2-system-overview)
3. [Actor Definitions and Trust Boundaries](#3-actor-definitions-and-trust-boundaries)
4. [Attack Surface Map](#4-attack-surface-map)
5. [Threat Analysis](#5-threat-analysis)
   - 5.1 [T-01: Governance Attacks](#t-01-governance-attacks)
   - 5.2 [T-02: Sybil Attacks on DAO Voting](#t-02-sybil-attacks-on-dao-voting)
   - 5.3 [T-03: Oracle Manipulation](#t-03-oracle-manipulation)
   - 5.4 [T-04: Fake Proof Submission](#t-04-fake-proof-submission)
   - 5.5 [T-05: NGO-Voter Collusion](#t-05-ngo-voter-collusion)
   - 5.6 [T-06: Smart Contract Vulnerabilities](#t-06-smart-contract-vulnerabilities)
   - 5.7 [T-07: Front-Running Attacks](#t-07-front-running-attacks)
   - 5.8 [T-08: Replay Attacks](#t-08-replay-attacks)
   - 5.9 [T-09: IPFS Data Tampering Attempts](#t-09-ipfs-data-tampering-attempts)
6. [Adversarial Failure Scenario](#6-adversarial-failure-scenario)
7. [Risk Summary Matrix](#7-risk-summary-matrix)
8. [Recommendations](#8-recommendations)
9. [Conclusion](#9-conclusion)

---

## 1. Executive Summary

This document presents a formal threat model for ReliefChain, a decentralized disaster relief fund management system deployed on Polygon PoS. The platform uses DAO governance, SSI-based identity verification, IPFS proof storage, and escrow smart contracts to manage relief funds for Eastern India (Assam, West Bengal).

The analysis covers nine attack vectors across six actor classes. Each threat is assessed for description, execution steps, system impact, probability, and mitigation strategies. One adversarial scenario in which the protocol fails is described in detail, along with remediation steps.

**Key Findings:**

| Severity | Count |
| -------- | ----- |
| Critical | 2     |
| High     | 4     |
| Medium   | 5     |
| Low      | 3     |

The most critical risks stem from SSI oracle compromise (enabling Sybil-based governance takeover) and NGO-voter collusion (enabling fraudulent fund extraction with real-looking proofs). The dual-gate architecture (governance approval AND proof verification) provides strong defense-in-depth, but several scenarios can bypass both gates simultaneously if the identity layer is subverted.

---

## 2. System Overview

ReliefChain enforces three core invariants:

1. **No fund moves without collective approval** — `ReliefVault.releaseFunds()` requires `msg.sender == TimelockController`, which only executes proposals approved by quorum vote in `GovernorRelief`.
2. **No vote without verified identity** — `GovernorRelief._castVote()` calls `identityGate.isVerified(account)` and reverts if the voter is unregistered. One DID maps to exactly one wallet.
3. **No claim without verifiable proof** — `ReliefVault.releaseFunds()` independently checks `proofRegistry.isAnchored(proposalId)` and validates the content hash.

**Contract inventory under review:**

| Contract             | Type            | Role                               |
| -------------------- | --------------- | ---------------------------------- |
| ReliefVault          | Upgradeable     | Escrow, fund custody and release   |
| GovernorRelief       | Non-upgradeable | DAO proposal lifecycle and voting  |
| IdentityGate         | Upgradeable     | SSI registry, Sybil resistance     |
| ProofRegistry        | Upgradeable     | IPFS CID and hash anchoring        |
| TimelockController   | Non-upgradeable | Delayed execution after vote       |
| IdentityVotesWrapper | Upgradeable     | ERC-5805 adapter (1-person-1-vote) |

---

## 3. Actor Definitions and Trust Boundaries

### 3.1 Legitimate Actors

| Actor                         | Role                                                                                                                                                   | Trust Level                |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------- |
| **Donors**                    | Contribute MATIC/ERC-20 to campaigns via `ReliefVault.donate()`.                                                                                       | Untrusted                  |
| **NGOs**                      | Submit IPFS proof bundles via `ProofRegistry.anchorProof()` and create fund-release proposals via `GovernorRelief.propose()`. Must be SSI-verified.    | Semi-trusted               |
| **DAO Voters**                | Cast votes on fund-release proposals. Must be SSI-verified. 1 person = 1 vote.                                                                         | Semi-trusted               |
| **Beneficiaries**             | Receive disbursed funds. Address is encoded in proposal calldata.                                                                                      | Untrusted                  |
| **Oracles / Proof Providers** | The SSI oracle (2-of-3 multi-sig) signs EIP-712 attestations that bind DIDs to wallet addresses. Also includes IPFS pinning services (Pinata, Infura). | Trusted (with constraints) |

### 3.2 Adversarial Actor

| Actor         | Motivation                                                                      | Capabilities                                                                                                                                                                            |
| ------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Attackers** | Steal escrowed funds, manipulate governance outcomes, disrupt relief operations | Can create wallets, submit transactions, monitor the mempool, deploy contracts, and bribe participants. May control one oracle node. May fabricate identities or collude with insiders. |

### 3.3 Trust Boundaries

```mermaid
flowchart TB
    subgraph PUB["PUBLIC — Untrusted"]
        D["Donors"]
        B["Beneficiaries"]
        MEV["External MEV Bots"]
        ATK["Attackers"]
    end

    TB1(["Trust Boundary 1\nSSI verification via IdentityGate.register()"])

    subgraph SSI["SSI-VERIFIED — Semi-trusted"]
        NGO["NGOs (Proposers)"]
        VOT["DAO Voters"]
    end

    TB2(["Trust Boundary 2\nMulti-sig key control + DAO governance"])

    subgraph PRIV["PRIVILEGED — Trusted"]
        ORA["SSI Oracle Multi-sig (2-of-3)"]
        TLC["TimelockController"]
        PIN["Pinning Services (Pinata / Infura)"]
    end

    TB3(["Trust Boundary 3\nImmutable on-chain execution rules"])

    subgraph PROTO["PROTOCOL LAYER — Trustless"]
        SC["Smart Contracts on Polygon PoS"]
    end

    PUB --> TB1 --> SSI --> TB2 --> PRIV --> TB3 --> PROTO
```

---

## 4. Attack Surface Map

| Surface                      | Entry Points                                                                                          | Assets at Risk                           |
| ---------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| **Smart Contracts**          | `donate()`, `releaseFunds()`, `propose()`, `castVote()`, `register()`, `anchorProof()`, `upgradeTo()` | Escrowed funds, governance integrity     |
| **DAO Governance**           | Proposal creation, vote casting, quorum threshold, timelock execution                                 | Fund disbursement authority              |
| **Identity Layer**           | `IdentityGate.register()`, oracle signature generation, DID issuance                                  | Sybil resistance, vote integrity         |
| **Proof Pipeline**           | IPFS upload, CID pinning, `ProofRegistry.anchorProof()`, content hash verification                    | Proof integrity, fund legitimacy         |
| **Off-Chain Infrastructure** | Express backend, Pinata/Infura APIs, The Graph subgraph, IPFS gateways                                | Data availability, user-facing integrity |
| **Mempool**                  | Transaction ordering on Polygon PoS                                                                   | Transaction fairness, donation matching  |

---

## 5. Threat Analysis

---

### T-01: Governance Attacks

**Severity:** High
**STRIDE Classification:** Elevation of Privilege, Tampering

#### Attack Description

An attacker manipulates the DAO governance process to pass a malicious fund-release proposal that funnels escrowed funds to an attacker-controlled address. This includes quorum manipulation (executing proposals when voter turnout is low), proposal payload injection (encoding a malicious `releaseFunds` call with an attacker-controlled beneficiary), and timelock bypass attempts.

#### Attack Execution Steps

1. The attacker monitors DAO activity and identifies a period of low voter engagement (holidays, off-hours, during an active disaster when legitimate voters are preoccupied).
2. The attacker creates a proposal with a misleading description (e.g., "Emergency relief for Assam flood zone") but encodes a `releaseFunds` call with their own wallet as the beneficiary.
3. The attacker and any colluding SSI-verified accounts vote FOR the proposal.
4. If the 10% quorum is met with these votes (possible when total verified voter count is low), the proposal passes.
5. After the 24-hour timelock delay, the attacker calls `execute()` and funds are transferred to the attacker's address.

Alternatively, the attacker may pursue a **governance parameter manipulation** path:

1. Propose a change to GovernorSettings to lower the quorum threshold to 1%.
2. If passed, all future proposals become trivially passable.
3. Submit and pass a follow-up malicious fund-release proposal.

#### System Impact

- **Financial loss:** Partial or total drain of campaign escrow balances.
- **Trust destruction:** Donors lose confidence in the protocol.
- **Precedent damage:** Successful attack encourages repeat attempts.

#### Probability

**Medium.** The SSI identity requirement makes casual governance attacks difficult (each vote requires a verified DID). However, a determined attacker with access to a small number of verified identities can attempt low-quorum exploitation. The 10% quorum on a small voter base (e.g., 50 verified voters means only 5 votes needed) increases feasibility.

#### Mitigation Strategies

| #   | Mitigation                                                                                                                                                                                                                                                                     | Status                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| 1   | **Minimum absolute quorum floor.** In addition to the 10% relative quorum, enforce a minimum absolute number (e.g., at least 10 votes) to prevent attacks on small voter pools.                                                                                                | Recommended                                                       |
| 2   | **24-hour timelock delay** provides a window for watchdog services to flag malicious proposals before execution. Integrate an automated proposal scanner that alerts stakeholders via Telegram/Discord when a proposal reaches Succeeded state.                                | Partially implemented (timelock exists; alerting not implemented) |
| 3   | **Proposal calldata transparency.** The frontend should decode and prominently display the beneficiary address and amount from the proposal calldata, not just the human-readable description. Voters must be able to verify that the description matches the on-chain action. | Recommended                                                       |
| 4   | **Guardian veto role.** Grant a trusted multi-sig (separate from the oracle) a time-limited veto power during the timelock window. The veto cancels execution but cannot redirect funds.                                                                                       | Recommended                                                       |
| 5   | **GovernorSettings changes gated by higher quorum.** Parameter changes (voting delay, period, quorum, proposal threshold) should require a supermajority (e.g., 66%) rather than simple majority.                                                                              | Recommended                                                       |

---

### T-02: Sybil Attacks on DAO Voting

**Severity:** Critical
**STRIDE Classification:** Spoofing, Elevation of Privilege

#### Attack Description

An attacker creates multiple fake identities, each backed by fabricated or stolen Verifiable Credentials, to register multiple wallets through `IdentityGate.register()`. Since ReliefChain uses 1-person-1-vote governance, controlling multiple verified identities grants disproportionate voting power, potentially enough to pass or block any proposal.

#### Attack Execution Steps

1. **Credential fabrication path:**
   - The attacker compromises or colludes with a trusted VC issuer (e.g., a corrupt official at a government registry).
   - The issuer creates multiple VCs for non-existent individuals, each with unique DIDs (`did:key:z6Mk...`).
   - The attacker presents each VC to the ReliefChain backend, which verifies the issuer signature (valid, since the issuer is legitimate) and signs EIP-712 attestations.
   - The attacker calls `IdentityGate.register()` for each fake identity from separate wallets.

2. **Credential theft path:**
   - The attacker purchases or steals real individuals' Verifiable Credentials (e.g., from data breaches or social engineering).
   - Presents stolen VPs to the backend and registers wallets under the stolen DIDs.

3. **Post-registration exploitation:**
   - The attacker now controls N verified wallets, each with 1 vote.
   - If N exceeds 10% of `totalVerified`, the attacker can single-handedly meet quorum and pass any proposal.
   - The attacker submits and approves a fraudulent fund-release proposal.

#### System Impact

- **Governance takeover:** Complete control of fund disbursement decisions.
- **Fund theft:** Direct extraction of escrowed MATIC/ERC-20 tokens to attacker-controlled addresses.
- **Systemic Sybil contamination:** Difficult to identify which identities are fake without re-verifying the entire registry.

#### Probability

**Medium-High.** The attack is feasible if the credential issuance ecosystem has weak controls. In Eastern India, identity systems are improving but institutional corruption remains a realistic threat vector. The on-chain cost per Sybil wallet is negligible (~$0.005 for registration on Polygon).

#### Mitigation Strategies

| #   | Mitigation                                                                                                                                                                                                                                            | Status                                                        |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 1   | **Restricted issuer registry.** Only DAO-approved issuer DIDs are accepted by the SSI verifier. The issuer list is governance-controlled and updated via proposal.                                                                                    | Implemented (architecture specifies DAO-governed issuer list) |
| 2   | **On-chain uniqueness enforcement.** `IdentityGate` enforces that each `didHash` maps to exactly one wallet coordinate and each wallet maps to exactly one DID. Re-registration after revocation is permanently blocked (DID binding is not cleared). | Implemented                                                   |
| 3   | **Rate limiting on oracle attestations.** The SSI oracle multi-sig should enforce a maximum number of registrations per time period (e.g., 50 per day) to bound the speed of Sybil infiltration.                                                      | Recommended                                                   |
| 4   | **Periodic identity audits.** Randomly sample verified identities and request re-presentation of VCs. Revoke identities that fail re-verification.                                                                                                    | Recommended                                                   |
| 5   | **Credential revocation checking.** The SSI verifier must check the issuer's revocation list before every attestation. If the issuer has revoked a credential, registration must be rejected.                                                         | Implemented (architecture specifies revocation checking)      |
| 6   | **Social graph analysis.** Off-chain monitoring for suspicious patterns: clusters of registrations from the same IP, rapid sequential registrations, or wallets that only vote identically. Flag for manual review.                                   | Recommended                                                   |
| 7   | **Escalating verification tiers.** New identities receive "provisional" status with limited capabilities (can vote but cannot propose). Full status requires a waiting period or endorsement from existing verified members.                          | Recommended                                                   |

---

### T-03: Oracle Manipulation

**Severity:** Critical
**STRIDE Classification:** Spoofing, Tampering

#### Attack Description

The SSI oracle (2-of-3 multi-sig) is the sole attestation authority for identity registration. If an attacker compromises 2 of the 3 oracle key holders, they gain the ability to forge valid EIP-712 attestations for arbitrary DID-to-wallet bindings. This completely bypasses the SSI verification pipeline and enables unrestricted Sybil identity creation.

#### Attack Execution Steps

1. **Key compromise path:**
   - The attacker identifies the 3 oracle key holders.
   - Through targeted phishing, malware, physical coercion, or insider access, the attacker compromises 2 of the 3 private keys.
   - The attacker can now produce valid threshold signatures without the backend verification step.

2. **Backend compromise path (alternative):**
   - The attacker compromises the Express backend server that performs VC verification and signs attestations.
   - If the backend holds the oracle signing key (or access to the signing service), the attacker can forge attestations by modifying the verification logic to accept any VC.
   - The attacker submits fabricated VPs that the compromised backend "verifies" and attests.

3. **Exploitation:**
   - Generate EIP-712 attestations for attacker-controlled wallets with fabricated DID hashes.
   - Register hundreds of Sybil identities on-chain.
   - Take over governance and drain funds (see T-01 and T-02).

#### System Impact

- **Identity layer compromise:** The entire Sybil resistance mechanism collapses.
- **Cascading governance failure:** Sybil accounts control voting; all protocol invariants that depend on honest voting become void.
- **Fund theft:** Unrestricted extraction of all escrowed funds.
- **Difficult recovery:** Identifying which identities were legitimately registered versus forged requires comparing against the issuer's ground truth, which may not be readily auditable on-chain.

#### Probability

**Low-Medium.** The 2-of-3 threshold provides some resilience, and key holders can use hardware wallets and MPC solutions. However, the oracle is a centralized trust anchor in an otherwise decentralized system, making it a high-value target.

#### Mitigation Strategies

| #   | Mitigation                                                                                                                                                                                                                               | Status      |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 1   | **Threshold signature scheme (2-of-3).** Oracle attestation requires 2 of 3 independent signers, each operated by a separate entity with independent infrastructure.                                                                     | Implemented |
| 2   | **Hardware-based key management.** Oracle keys stored in HSMs or hardware wallets. Private keys never exist in plaintext on server disks.                                                                                                | Recommended |
| 3   | **Key rotation via DAO governance.** The `updateOracle()` function allows the DAO to rotate the oracle address in the event of suspected compromise.                                                                                     | Implemented |
| 4   | **Registration rate monitoring.** Anomaly detection on the rate of `IdentityRegistered` events. A sudden spike triggers automatic pause of new registrations pending DAO review.                                                         | Recommended |
| 5   | **Time-delayed registration.** Newly registered identities enter a "cooling off" period (e.g., 48 hours) before gaining voting rights. This provides a window to detect and revoke Sybil registrations before they can vote.             | Recommended |
| 6   | **Separation of signing and verification.** The backend verifies VCs and produces an unsigned attestation request. The oracle signers independently verify the request (or a digest thereof) before signing. No single point of failure. | Recommended |
| 7   | **On-chain registration cap.** `IdentityGate` enforces a per-epoch (e.g., per-day) cap on new registrations. Exceeding the cap requires DAO approval.                                                                                    | Recommended |

---

### T-04: Fake Proof Submission

**Severity:** High
**STRIDE Classification:** Tampering, Repudiation

#### Attack Description

A malicious or compromised NGO submits fabricated proof artifacts (doctored photos, fake invoices, forged beneficiary attestations) to the IPFS proof pipeline and anchors the fraudulent CID on-chain via `ProofRegistry.anchorProof()`. The dual-gate mechanism requires both governance approval and proof existence, but if voters fail to detect the fraud, the fake proof satisfies Gate 2 while a manipulated vote satisfies Gate 1.

#### Attack Execution Steps

1. The attacker (a registered, SSI-verified NGO or someone who has compromised an NGO's wallet) prepares fraudulent proof artifacts:
   - AI-generated or stock geotagged photos with manipulated EXIF metadata (GPS coordinates pointing to the disaster zone, recent timestamps).
   - Fabricated invoices from non-existent suppliers.
   - Forged beneficiary attestation files listing phantom recipients.
2. The attacker uploads the fabricated bundle to IPFS via the backend. The backend pins it and returns a valid CID.
3. The attacker calls `ProofRegistry.anchorProof(proposalId, cid, contentHash)` with the fraudulent CID and its keccak256 hash.
4. The attacker creates a `GovernorRelief.propose()` call with the fraudulent proof CID in the description.
5. Voters fetch the proof from IPFS. The artifacts look superficially plausible (correct location, dates, formatting).
6. The proposal passes governance, is queued in the Timelock, and executes. Funds are released to the attacker-controlled "beneficiary" address.

#### System Impact

- **Fund misappropriation:** Escrowed relief funds are extracted under false pretenses.
- **Beneficiary harm:** Actual disaster victims do not receive aid.
- **Audit trail pollution:** The on-chain record shows a "successful" relief disbursement that never occurred, undermining the platform's transparency value proposition.

#### Probability

**Medium.** The human-in-the-loop verification by DAO voters is the primary defense, and its effectiveness depends on voter diligence, expertise, and the sophistication of the fabrication. AI-generated images are increasingly difficult to detect, and voters may lack local knowledge to verify GPS coordinates or supplier legitimacy.

#### Mitigation Strategies

| #   | Mitigation                                                                                                                                                                                                                                                                 | Status                                                                          |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 1   | **Multi-source proof corroboration.** Require proof bundles to include at least 2 independent evidence types (e.g., geotagged photo + third-party invoice + beneficiary attestation). Single-artifact proofs are rejected by the frontend.                                 | Recommended                                                                     |
| 2   | **EXIF metadata validation.** Backend Stage 1 validation extracts and cross-references GPS coordinates against the campaign's declared disaster region. Photos geolocated outside the target area are flagged.                                                             | Partially implemented (EXIF extraction exists; cross-referencing not specified) |
| 3   | **Content authenticity signatures.** Require photos to carry C2PA (Coalition for Content Provenance and Authenticity) metadata proving they were captured by a real camera, not AI-generated.                                                                              | Recommended (long-term)                                                         |
| 4   | **Third-party verification bounties.** Establish a dispute period during the 24-hour timelock window. Anyone can challenge a proof by staking a bond. Challenged proposals are paused for extended review. DAO voters re-examine the proof with the challenger's evidence. | Recommended                                                                     |
| 5   | **NGO reputation scoring.** Track historical proposal outcomes per NGO. NGOs with 100% approval rate and no disputes build reputation. New or low-reputation NGOs face higher scrutiny (longer voting periods, higher quorum).                                             | Recommended                                                                     |
| 6   | **Ground-truth oracle integration.** Partner with local government agencies or independent observers who can attest to relief operations independently. Their attestation is a supplementary (not mandatory) signal for voters.                                            | Recommended                                                                     |

---

### T-05: NGO-Voter Collusion

**Severity:** High
**STRIDE Classification:** Tampering, Elevation of Privilege

#### Attack Description

A malicious NGO colludes with a subset of SSI-verified DAO voters to pass fraudulent fund-release proposals. The NGO submits fabricated or exaggerated proofs, and the colluding voters approve the proposals regardless of proof quality. Unlike T-04 (which relies on deception), this attack succeeds even when the fraud is detectable, because the colluding voters intentionally ignore it.

#### Attack Execution Steps

1. The NGO identifies or recruits a group of SSI-verified voters. Recruitment may involve:
   - Direct bribery (off-chain payments in fiat or cryptocurrency).
   - Social pressure in tightly-knit communities.
   - Reciprocal arrangements ("vote for my proposal and I'll vote for yours").
2. The NGO submits a fund-release proposal with inflated amounts or fabricated proofs.
3. The colluding voter bloc votes FOR the proposal.
4. If the colluding bloc constitutes more than 10% of total verified voters (meeting quorum) and outnumbers honest opponents, the proposal passes.
5. After the 24-hour timelock, funds are released to a beneficiary address controlled by the NGO or a co-conspirator.
6. The extracted funds are split among the colluding parties off-chain.

#### System Impact

- **Systematic fund siphoning:** Unlike a one-time attack, collusion can be repeated across multiple proposals, gradually draining campaign balances.
- **Erosion of democratic governance:** Honest voters become discouraged when they see fraudulent proposals consistently passing.
- **Detection difficulty:** Collusion is difficult to distinguish from legitimate agreement. On-chain data shows normal-looking votes.

#### Probability

**Medium.** Collusion is one of the hardest governance attacks to prevent in any voting system. The 1-person-1-vote model limits the scale (each conspirator contributes only 1 vote), but in a small voter pool, a few colluders can dominate outcomes. Regional disaster relief platforms often have a concentrated, socially-connected voter base, increasing collusion risk.

#### Mitigation Strategies

| #   | Mitigation                                                                                                                                                                                                                                                                 | Status                  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| 1   | **Commit-reveal voting.** Implement a two-phase voting scheme where votes are committed as hashed secrets in phase 1 and revealed in phase 2. This prevents voters from coordinating in real time based on visible vote tallies.                                           | Recommended             |
| 2   | **Voter staking and slashing.** Require voters to lock a small MATIC bond when voting. If a proposal is later proven fraudulent (via dispute resolution), voters who voted FOR are slashed. This makes collusion economically costly.                                      | Recommended             |
| 3   | **Random voter committees.** For each proposal, randomly select a committee from the verified voter pool (e.g., 15 voters from 100). Colluding parties cannot guarantee their members are selected. Committee membership is revealed only after the voting delay.          | Recommended             |
| 4   | **Conviction voting or quadratic mechanisms.** Replace simple majority with conviction voting (votes are weighted by time locked) or quadratic voting (cost of additional votes increases quadratically). These mechanisms increase the cost of concentrated coordination. | Recommended (long-term) |
| 5   | **Post-execution audits.** Randomly sample executed proposals for post-disbursement verification. An independent audit committee (or automated system) verifies that relief was actually delivered. Discrepancies trigger NGO suspension and future fund recovery.         | Recommended             |
| 6   | **Vote diversity metrics.** Monitor voting patterns for statistical anomalies: groups of addresses that always vote identically, addresses that only vote on specific NGOs' proposals, etc. Flag correlated clusters for investigation.                                    | Recommended             |
| 7   | **Whistleblower incentives.** Allocate a percentage of recovered funds (from proven fraud) to whistleblowers who report collusion with verifiable evidence.                                                                                                                | Recommended             |

---

### T-06: Smart Contract Vulnerabilities

**Severity:** Critical (reentrancy, access control) to Medium (overflow, proxy)
**STRIDE Classification:** Tampering, Elevation of Privilege, Denial of Service

#### Attack Description

Exploitable bugs in the Solidity smart contracts (ReliefVault, GovernorRelief, IdentityGate, ProofRegistry) could allow an attacker to bypass access controls, drain funds, manipulate governance state, or permanently brick the protocol. Key areas of concern include reentrancy in fund disbursement, access control misconfiguration, proxy storage collisions during upgrades, and integer handling.

#### Attack Execution Steps

**Scenario A: Reentrancy on `releaseFunds()`**

1. The attacker deploys a malicious contract with a `receive()` function that re-enters `ReliefVault.releaseFunds()`.
2. The malicious contract is set as the beneficiary in a fund-release proposal.
3. When `releaseFunds()` sends MATIC via `beneficiary.call{value: amount}("")`, the malicious contract's `receive()` re-enters `releaseFunds()`.
4. If the `proposalExecuted` flag or `totalDisbursed` update occurs after the external call, the re-entrant call bypasses these checks and drains additional funds.

_Current assessment: This scenario is mitigated by the checks-effects-interactions pattern and ReentrancyGuard in the current implementation._

**Scenario B: Proxy Storage Collision**

1. A contract upgrade is proposed and approved by the DAO.
2. The new implementation reorders state variables or introduces a variable that collides with existing storage slots.
3. After the upgrade, `governance` or `proofRegistry` pointers are overwritten with garbage data.
4. `releaseFunds()` reads a corrupted `governance` address, potentially matching an attacker's address.

**Scenario C: `uint96` Truncation in Campaign Balances**

1. A campaign receives donations exceeding `uint96` max (approximately 79 billion MATIC).
2. The `totalRaised` field silently wraps around (Solidity 0.8.20 would revert on overflow, but downcasting via `uint96(msg.value)` does not revert in all contexts depending on the Solidity version and explicit cast semantics).
3. If truncation occurs, the campaign balance becomes incorrect, and subsequent `releaseFunds()` calls may revert or under-disburse.

#### System Impact

- **Reentrancy:** Complete fund drain from the ReliefVault. Catastrophic financial loss.
- **Storage collision:** Protocol bricking or access control bypass. May require redeployment and fund migration.
- **Integer issues:** Accounting errors leading to stuck funds or incorrect disbursement.

#### Probability

- **Reentrancy:** Low (mitigated by CEI + ReentrancyGuard).
- **Storage collision:** Low-Medium (mitigated by UUPS and OpenZeppelin tooling, but requires rigorous CI enforcement).
- **Integer truncation:** Low (realistic donation amounts are well within `uint96` range; Solidity 0.8.20 checked arithmetic catches most overflows).

#### Mitigation Strategies

| #   | Mitigation                                                                                                                                                                                      | Status                                 |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| 1   | **Checks-effects-interactions pattern.** `releaseFunds()` sets `proposalExecuted[proposalId] = true` and updates `totalDisbursed` before the external `.call{value}`.                           | Implemented                            |
| 2   | **ReentrancyGuard.** `nonReentrant` modifier on `releaseFunds()` provides defense-in-depth.                                                                                                     | Implemented                            |
| 3   | **SafeERC20.** All ERC-20 interactions use OpenZeppelin's `SafeERC20` library.                                                                                                                  | Implemented                            |
| 4   | **Storage gap reservation.** All upgradeable contracts should include `uint256[50] private __gap;` to reserve storage slots for future upgrades.                                                | Recommended (verify in implementation) |
| 5   | **`@openzeppelin/hardhat-upgrades` validation.** CI pipeline must run `validateUpgrade()` on every pull request that modifies contract code. Reject storage-incompatible changes automatically. | Recommended                            |
| 6   | **Formal verification of core invariants.** Use Certora or Halmos to formally verify that `totalDisbursed <= totalRaised` is an invariant of `ReliefVault`.                                     | Recommended                            |
| 7   | **Comprehensive test suite.** Unit tests, integration tests, and fuzz tests (Foundry/Echidna) covering all state transitions, edge cases, and failure modes.                                    | Recommended                            |
| 8   | **External audit.** Engage a reputable smart contract auditing firm (e.g., Trail of Bits, OpenZeppelin, Consensys Diligence) before mainnet deployment.                                         | Recommended                            |
| 9   | **Explicit overflow checks on `uint96` downcasts.** Add `require(msg.value <= type(uint96).max, "Amount exceeds uint96")` before casting.                                                       | Recommended                            |

---

### T-07: Front-Running Attacks

**Severity:** Low to Medium
**STRIDE Classification:** Information Disclosure, Tampering

#### Attack Description

An attacker monitors the Polygon mempool for pending ReliefChain transactions and submits competing transactions with higher gas prices to manipulate execution order. Potential targets include donation matching, proposal execution, and proof anchoring.

#### Attack Execution Steps

**Scenario A: Donation Matching Front-Run**

1. A matching program promises to double donations: for every MATIC donated, a matching fund contributes an additional MATIC.
2. The attacker monitors the mempool for large `donate()` calls.
3. The attacker front-runs with their own `donate()` of a small amount to capture matching funds before the legitimate donor's transaction is processed.
4. The legitimate donor's donation may exceed the remaining matching pool.

**Scenario B: Proof Anchoring Race**

1. NGO A and NGO B both prepare proof bundles for the same proposal ID.
2. NGO A broadcasts `anchorProof(proposalId, cidA, hashA)`.
3. NGO B (or an attacker) sees the pending transaction, quickly prepares an alternative proof, and front-runs with `anchorProof(proposalId, cidB, hashB)` at higher gas.
4. NGO B's proof is anchored first. Since `ProofRegistry` allows only one proof per proposal (immutable after anchoring), NGO A's legitimate proof is permanently rejected.

**Scenario C: Governance Execution Sniping**

1. A proposal passes and is queued in the Timelock.
2. After the 24-hour delay, the `execute()` function becomes callable by anyone.
3. An MEV bot front-runs the intended executor to call `execute()` first (no direct financial gain but may cause gas waste or timing issues for the legitimate caller).

#### System Impact

- **Donation matching:** Financial loss for matching pool or donors. Unfair allocation of matched funds.
- **Proof anchoring:** Legitimate proof may be permanently blocked, requiring the creation of a new proposal. Delays fund disbursement to disaster victims.
- **Execution sniping:** Minor nuisance; no fund loss since `releaseFunds()` sends to the pre-encoded beneficiary regardless of who calls `execute()`.

#### Probability

- **Donation matching:** Low (only relevant if a matching program exists; not currently part of the protocol).
- **Proof anchoring:** Low-Medium (requires the attacker to know the proposal ID in advance and prepare a proof before the legitimate NGO).
- **Execution sniping:** Low (no financial incentive for the attacker).

#### Mitigation Strategies

| #   | Mitigation                                                                                                                                                                                                                           | Status                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| 1   | **No on-chain donation matching.** If matching is desired, implement it off-chain or via commit-reveal to prevent front-running.                                                                                                     | N/A (no matching implemented) |
| 2   | **Proposal-bound proof anchoring.** Require that `anchorProof()` is callable only by the proposal's original proposer (the NGO that called `propose()`). This prevents third parties from front-running proof anchoring.             | Recommended                   |
| 3   | **Private mempool / Flashbots Protect.** For sensitive transactions (proof anchoring, proposal creation), route through Flashbots Protect or Polygon's equivalent private mempool to hide transactions from public mempool watchers. | Recommended                   |
| 4   | **Commit-reveal for voting.** If vote tallies are visible during the voting period, late voters can be influenced. Commit-reveal hides votes until the reveal phase.                                                                 | Recommended                   |
| 5   | **No financial incentive in execution.** `execute()` is permissionless by design (OpenZeppelin Governor). Since the beneficiary is pre-encoded, execution sniping is harmless. No change needed.                                     | Acceptable risk               |

---

### T-08: Replay Attacks

**Severity:** High
**STRIDE Classification:** Spoofing, Tampering

#### Attack Description

An attacker captures a valid signed message or transaction and replays it in a different context to achieve an unintended effect. In ReliefChain, replay targets include: identity registration (re-using an oracle attestation to register a different wallet), cross-chain replay (replaying Polygon transactions on another EVM chain), governance execution replay (re-executing a previously executed proposal), and proof anchoring replay (re-anchoring an already-anchored proposal).

#### Attack Execution Steps

**Scenario A: Identity Registration Replay**

1. Alice registers her identity via `IdentityGate.register(didHash, wallet, oracleSignature, nonce, expiry)`.
2. An attacker observes the transaction calldata (public on Polygon).
3. The attacker attempts to call `register(didHash, differentWallet, oracleSignature, nonce, expiry)` to bind Alice's DID to the attacker's wallet.

**Scenario B: Cross-Chain Replay**

1. A user registers their identity on Polygon (chain ID 137).
2. The attacker replays the exact same call on another EVM chain (e.g., Ethereum mainnet, chain ID 1) where a ReliefChain fork or test deployment exists.

**Scenario C: Double-Execution of Fund Release**

1. A proposal is executed, releasing funds to a beneficiary.
2. The attacker attempts to call `execute()` again on the same proposal to release funds a second time.

#### System Impact

- **Registration replay:** Wallet hijacking of an identity binding; the attacker gains the victim's voting power.
- **Cross-chain replay:** Identity or fund operations replayed on an unintended chain.
- **Double-execution:** Double disbursement, draining campaign balances.

#### Probability

- **Registration replay:** Low (mitigated by nonce consumption, wallet binding in signature, and DID uniqueness checks).
- **Cross-chain replay:** Low (mitigated by EIP-712 domain separator with chain ID).
- **Double-execution:** Very Low (three-layer defense: TimelockController, Governor state machine, ReliefVault `proposalExecuted` flag).

#### Mitigation Strategies

| #   | Mitigation                                                                                                                                                                                                                                        | Status      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 1   | **Nonce consumption.** `IdentityGate` uses `consumedNonces[keccak256(didHash, nonce)]` to permanently record used nonces. Replayed signatures are rejected.                                                                                       | Implemented |
| 2   | **Signature expiry.** Oracle attestations include an `expiry` timestamp. Expired signatures cannot be used.                                                                                                                                       | Implemented |
| 3   | **Wallet binding in signature.** The EIP-712 typed data includes `wallet` as a signed field. Changing the target wallet invalidates the signature.                                                                                                | Implemented |
| 4   | **EIP-712 domain separator with `chainId` and `verifyingContract`.** Prevents cross-chain and cross-contract replay.                                                                                                                              | Implemented |
| 5   | **Three-layer double-spend prevention.** TimelockController consumes operation hash after execution. Governor transitions proposal to `Executed` state. ReliefVault sets `proposalExecuted[proposalId] = true`. All three checks are independent. | Implemented |
| 6   | **DID uniqueness enforcement.** `didToAddress[didHash] != address(0)` check prevents re-registration of the same DID, even with a different nonce.                                                                                                | Implemented |

---

### T-09: IPFS Data Tampering Attempts

**Severity:** Medium
**STRIDE Classification:** Tampering, Denial of Service

#### Attack Description

An attacker attempts to compromise the integrity or availability of proof artifacts stored on IPFS. Since IPFS is content-addressed (CIDs are deterministic hashes of content), direct modification of pinned data is cryptographically impossible without changing the CID. However, the attacker can pursue availability attacks, gateway manipulation, and social engineering paths.

#### Attack Execution Steps

**Scenario A: Content Availability Attack (Unpinning)**

1. Proof artifacts are pinned via Pinata and Infura.
2. The attacker gains access to the Pinata API key (e.g., from a compromised `.env` file or backend server).
3. The attacker unpins all proof CIDs.
4. Over time, IPFS garbage collection removes the unpinned content from the network.
5. Voters attempting to verify proof for active proposals receive "content not found" errors.
6. The attacker submits proposals that reference unavailable proofs, banking on voter fatigue ("the proof is probably valid even though I can't load it").

**Scenario B: Gateway Manipulation**

1. ReliefChain's frontend resolves IPFS CIDs via a specific gateway (e.g., `https://gateway.pinata.cloud/ipfs/{cid}`).
2. The attacker compromises the gateway provider's infrastructure or performs a DNS hijack on the gateway domain.
3. The gateway returns manipulated content for valid CIDs (the attacker substitutes fraudulent proof for the content behind a legitimate CID).
4. Voters view the manipulated content and make decisions based on false information.

**Scenario C: CID-Hash Mismatch Exploit**

1. The attacker crafts a proof bundle whose keccak256 hash collides with a legitimate bundle's hash. (Note: this requires a keccak256 preimage or collision attack, which is computationally infeasible with current technology.)
2. Alternative: the attacker exploits a bug in the backend's hashing logic where the content hash computed at pinning time does not match the actual content stored on IPFS.

#### System Impact

- **Availability attack:** Voters cannot verify proofs, leading to uninformed votes or proposal gridlock.
- **Gateway manipulation:** Voters vote based on false evidence. If the on-chain keccak256 hash is not independently verified, fraudulent proposals may pass.
- **Hash mismatch:** Theoretical only with current cryptographic assumptions.

#### Probability

- **Availability attack:** Medium (depends on Pinata/Infura API key security and whether dual-pinning is operational).
- **Gateway manipulation:** Low-Medium (requires compromising a third-party CDN provider, but DNS attacks are a known threat vector).
- **Hash mismatch:** Negligible (keccak256 collision resistance).

#### Mitigation Strategies

| #   | Mitigation                                                                                                                                                                                                                                                                                                              | Status                                            |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| 1   | **Dual-pinning.** Proof bundles are pinned to both Pinata and Infura IPFS simultaneously. Loss of one provider's pins does not affect availability.                                                                                                                                                                     | Implemented (architecture specifies dual-pinning) |
| 2   | **Client-side hash verification.** The frontend (or a browser extension) fetches the proof content from IPFS, computes its keccak256 hash, and compares against the on-chain `contentHash` in `ProofRegistry`. If they mismatch, the UI displays a "PROOF INTEGRITY FAILED" warning. This defeats gateway manipulation. | Recommended                                       |
| 3   | **Multiple gateway resolution.** The frontend resolves CIDs from at least 2 independent gateways (Pinata, Infura, dweb.link) and cross-references responses. Disagreement triggers a warning.                                                                                                                           | Recommended                                       |
| 4   | **API key rotation and access control.** Pinata/Infura API keys are stored in a secrets manager (not `.env`), rotated regularly, and scoped to minimum permissions (pin-only; no unpin capability from the application service).                                                                                        | Recommended                                       |
| 5   | **Local IPFS node for voters.** Encourage voters to run local IPFS nodes and resolve CIDs directly from the DHT, bypassing gateway trust entirely. Provide a lightweight IPFS companion setup guide.                                                                                                                    | Recommended                                       |
| 6   | **On-chain availability oracle.** An off-chain service periodically checks that all anchored CIDs are retrievable. If a CID becomes unavailable, the oracle emits a warning (off-chain notification) and the DAO can pause related proposals.                                                                           | Recommended                                       |

---

## 6. Adversarial Failure Scenario

### Scenario: Coordinated Oracle Compromise and NGO Collusion Leading to Complete Fund Drain

This scenario describes a realistic attack chain in which current protocol defenses are insufficient and the attacker successfully extracts a significant portion of escrowed funds.

#### Preconditions

- ReliefChain has been operating for 6 months with 120 verified voters and 3 active campaigns holding a combined 150,000 MATIC (~$120,000).
- The SSI oracle operates as a 2-of-3 multi-sig. Two of the three keyholders are employees of the same organization.
- There is no registration rate limiter, no cooling-off period for new identities, and no commit-reveal voting.

#### Attack Chain

**Phase 1: Oracle Compromise (Week 1)**

An attacker bribes or coerces the two same-organization keyholders, obtaining access to their signing keys. The attacker now controls the oracle threshold and can produce valid EIP-712 attestations without legitimate VC verification.

**Phase 2: Silent Sybil Buildup (Weeks 2-3)**

The attacker registers 30 Sybil identities over a 2-week period (approximately 2 per day to avoid detection). Each registration is from a unique wallet and uses a unique fabricated DID hash. The total verified voter count rises from 120 to 150. The attacker's 30 Sybil accounts represent 20% of the voter pool.

**Phase 3: Colluding NGO Preparation (Week 3)**

One of the 30 Sybil identities is an SSI-verified "NGO" that registers as a proof submitter. This NGO prepares a series of fraudulent proof bundles: AI-generated photos with fabricated EXIF data, fictitious invoices, and forged beneficiary lists. These are pinned to IPFS.

**Phase 4: Proposal Blitz (Week 4)**

The colluding NGO submits 5 fund-release proposals in rapid succession, each requesting 25,000-30,000 MATIC from different campaigns. Each proposal has an anchored proof CID. The descriptions are well-formatted and reference real disaster zones.

**Phase 5: Coordinated Voting (Week 4-5)**

The 30 Sybil accounts vote FOR all 5 proposals. The 10% quorum requires 15 votes (10% of 150). The attacker controls 30 votes, easily meeting quorum and majority. Even if some honest voters vote AGAINST, they are outnumbered 30-to-N.

**Phase 6: Extraction (Week 5)**

After the 24-hour timelock delay, the proposals are executed. `releaseFunds()` passes both gates: governance approved (Gate 1) and proof anchored (Gate 2). Five transactions transfer a total of 140,000 MATIC to attacker-controlled addresses. The funds are bridged off Polygon and laundered through a mixer.

#### Why the Protocol Fails

| Defense                        | Why It Fails                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------------ |
| SSI Identity Verification      | Oracle is compromised; fake attestations pass on-chain signature verification.                   |
| 1-Person-1-Vote                | Enforced correctly, but 30 Sybil persons each get 1 vote.                                        |
| DID Uniqueness                 | Each Sybil has a unique fabricated DID hash. On-chain check passes.                              |
| 10% Quorum                     | 30 votes exceed the 15-vote quorum on a 150-voter base.                                          |
| 24-Hour Timelock               | No automated monitoring or guardian veto exists. The 24 hours pass without intervention.         |
| Dual-Gate (Governance + Proof) | Both gates are satisfied: the vote passes, and the proof is anchored (even though it is fake).   |
| IPFS Content Addressing        | CID is valid for the fake content. The content hash matches. The content is fake but consistent. |
| Human-in-the-loop Proof Review | Honest voters are outnumbered. Even if they identify the fraud, their NO votes are insufficient. |

#### Remediation: How to Prevent This Failure

The following combination of mitigations would have prevented or significantly disrupted this attack:

1. **Organizational separation of oracle keyholders (prevents Phase 1).** Mandate that all 3 oracle signers represent independent organizations with no employment or financial relationship. Conduct background checks on keyholder affiliations. This makes bribing or coercing 2-of-3 significantly harder.

2. **Registration rate limiter with anomaly detection (disrupts Phase 2).** Implement an on-chain per-epoch registration cap (e.g., max 5 new registrations per day). An off-chain monitoring bot alerts the DAO when registration rates exceed historical norms. The sudden addition of 2 new identities per day over 2 weeks (when the historical average is 0.5/day) is flagged for investigation.

3. **Cooling-off period for new identities (disrupts Phase 5).** Newly registered identities must wait 7 days before gaining voting rights. This creates a minimum 3-week delay between Sybil registration and vote-readiness, giving the community more time to notice anomalous registration patterns.

4. **Guardian veto during timelock (prevents Phase 6).** A trusted multi-sig (3-of-5, composed of prominent community members and external auditors) holds a `cancel()` permission on the TimelockController. During the 24-hour delay, the guardian can cancel suspicious proposals. The guardian can only cancel, never redirect funds.

5. **Commit-reveal voting (disrupts Phase 5 coordination).** If votes are hidden until the reveal phase, the attacker cannot confirm that all 30 Sybil accounts have voted correctly until after the reveal. Miscommunication among distributed Sybil wallets (managed by one person, but operated from different IP addresses to avoid detection) increases the risk of errors.

6. **Absolute quorum floor (disrupts Phase 5).** Require a minimum of 25 unique voters (regardless of percentage) to achieve quorum. On a 150-voter base, the attacker would need 25 of their 30 Sybils to vote, leaving very little margin for error and making the coordinated voting block more conspicuous.

7. **Post-execution audit with fund recovery (mitigates Phase 6 damage).** Implement a 48-hour withdrawal delay on released funds (held in a secondary escrow). During this period, a fraud proof can be submitted. If the audit committee confirms fraud, the withdrawal is reversed. This limits the damage even if all prior defenses are bypassed.

---

## 7. Risk Summary Matrix

| ID   | Threat                         | Severity | Probability | Current Mitigation Status                      | Residual Risk |
| ---- | ------------------------------ | -------- | ----------- | ---------------------------------------------- | ------------- |
| T-01 | Governance attacks             | High     | Medium      | Partial (timelock, SSI-gating)                 | Medium        |
| T-02 | Sybil attacks on DAO voting    | Critical | Medium-High | Partial (DID uniqueness, issuer registry)      | High          |
| T-03 | Oracle manipulation            | Critical | Low-Medium  | Partial (2-of-3 multi-sig)                     | Medium        |
| T-04 | Fake proof submission          | High     | Medium      | Partial (human review, dual-gate)              | Medium        |
| T-05 | NGO-voter collusion            | High     | Medium      | Minimal                                        | High          |
| T-06 | Smart contract vulnerabilities | Critical | Low         | Strong (CEI, ReentrancyGuard, SafeERC20)       | Low           |
| T-07 | Front-running attacks          | Low      | Low-Medium  | Partial (no financial incentive in most cases) | Low           |
| T-08 | Replay attacks                 | High     | Very Low    | Strong (nonces, EIP-712, three-layer guard)    | Very Low      |
| T-09 | IPFS data tampering            | Medium   | Medium      | Partial (dual-pinning, content addressing)     | Medium        |

---

## 8. Recommendations

### Priority 1 — Critical (implement before mainnet)

| #   | Recommendation                                                                                        | Addresses  |
| --- | ----------------------------------------------------------------------------------------------------- | ---------- |
| 1   | Enforce organizational separation of oracle keyholders. Conduct independence audits.                  | T-03       |
| 2   | Add an on-chain registration rate limiter to `IdentityGate` (max N registrations per epoch).          | T-02, T-03 |
| 3   | Implement a cooling-off period for new identities (7-day delay before voting rights activate).        | T-02, T-03 |
| 4   | Add a guardian veto role on TimelockController for emergency proposal cancellation.                   | T-01, T-05 |
| 5   | Add explicit `uint96` overflow checks on donation amounts (`require(msg.value <= type(uint96).max)`). | T-06       |
| 6   | Engage an external smart contract audit before mainnet deployment.                                    | T-06       |
| 7   | Run `@openzeppelin/hardhat-upgrades` `validateUpgrade()` in CI for every contract change.             | T-06       |

### Priority 2 — High (implement within 30 days of mainnet)

| #   | Recommendation                                                                                                                 | Addresses  |
| --- | ------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| 8   | Implement client-side keccak256 hash verification of IPFS proof content against on-chain `contentHash`.                        | T-09       |
| 9   | Restrict `anchorProof()` to only the proposal's original proposer.                                                             | T-07       |
| 10  | Implement automated proposal monitoring and alerting (Telegram/Discord notifications for Succeeded proposals during timelock). | T-01, T-05 |
| 11  | Enforce a minimum absolute quorum floor (e.g., 10 or 25 votes, whichever is appropriate for the voter pool size).              | T-01, T-02 |
| 12  | Add `uint256[50] private __gap;` storage gaps to all upgradeable contracts.                                                    | T-06       |

### Priority 3 — Medium (implement within 90 days of mainnet)

| #   | Recommendation                                                                               | Addresses  |
| --- | -------------------------------------------------------------------------------------------- | ---------- |
| 13  | Implement commit-reveal voting to prevent real-time vote coordination.                       | T-05, T-07 |
| 14  | Implement voter staking and slashing for fraud deterrence.                                   | T-05       |
| 15  | Add proposal-level dispute mechanism with bond-backed challenges during the timelock window. | T-04       |
| 16  | Deploy vote pattern analysis (off-chain) to detect statistically anomalous voting clusters.  | T-05       |
| 17  | Use multiple independent IPFS gateways for proof resolution with cross-reference validation. | T-09       |
| 18  | Store Pinata/Infura API keys in a secrets manager; scope to pin-only permissions.            | T-09       |
| 19  | Implement NGO reputation scoring based on historical proposal outcomes.                      | T-04       |

### Priority 4 — Low (long-term hardening)

| #   | Recommendation                                                               | Addresses        |
| --- | ---------------------------------------------------------------------------- | ---------------- |
| 20  | Explore random voter committee selection per proposal.                       | T-05             |
| 21  | Integrate C2PA content authenticity metadata for photo proofs.               | T-04             |
| 22  | Explore quadratic or conviction voting mechanisms.                           | T-05             |
| 23  | Implement formal verification (Certora/Halmos) for core invariants.          | T-06             |
| 24  | Add post-execution audit with secondary escrow and 48-hour withdrawal delay. | T-01, T-04, T-05 |

---

## 9. Conclusion

ReliefChain's architecture demonstrates strong security fundamentals: the dual-gate release mechanism, SSI-based Sybil resistance, immutable proof anchoring, three-layer replay protection, and checks-effects-interactions patterns with ReentrancyGuard provide robust defense-in-depth at the smart contract layer.

The primary residual risks lie at the human and institutional layers: oracle key compromise, NGO-voter collusion, and credential fabrication. These are threats that cannot be fully addressed by code alone and require procedural controls, monitoring infrastructure, and incentive design.

The adversarial failure scenario in Section 6 demonstrates that a coordinated attacker who compromises the oracle and builds a Sybil voter bloc can bypass all existing defenses. The recommended mitigations (organizational separation, rate limiting, cooling-off periods, guardian veto, commit-reveal voting) address this failure mode through a layered approach.

No smart contract system is immune to governance capture when the identity layer is compromised. The priority for ReliefChain is to harden the oracle and identity infrastructure with the same rigor applied to the financial smart contracts.

---

_End of Report_
