# ReliefChain — Smart Contract Correctness Proof and Security Analysis

---

## 1. Smart Contract Invariants

These invariants must hold at all times. If any invariant is violated, the system is in an unsafe state.

### Invariant 1: Funds Cannot Be Released Without Quorum + Proof Hash Match

```
INVARIANT: For any call to DonationManager.releaseFunds():
  (1) msg.sender == TimelockController address
  AND
  (2) ProofRegistry.isAnchored(proposalId) == true
  AND
  (3) ProofRegistry.contentHash(proposalId) == expectedProofHash
  AND
  (4) proposalExecuted[proposalId] == false (no double spend)
  AND
  (5) campaign.totalRaised - campaign.totalDisbursed >= amount

  If ANY condition fails, the transaction reverts.
```

**Proof:**

- Condition (1) is enforced by the `onlyGovernance` modifier: `if (msg.sender != governance) revert OnlyGovernance()`.
- Condition (2) is checked explicitly: `if (!proofRegistry.isAnchored(proposalId)) revert ProofNotAnchored()`.
- Condition (3) is checked explicitly: `if (storedHash != expectedProofHash) revert ProofHashMismatch()`.
- Condition (4) is checked and set atomically: `if (proposalExecuted[proposalId]) revert ProposalAlreadyExecuted()` followed by `proposalExecuted[proposalId] = true`.
- Condition (5) is checked: `if (available < amount) revert InsufficientBalance()`.

The TimelockController only executes proposals that pass the DAOGovernance quorum vote. Therefore:

```
releaseFunds() executes ONLY IF:
  quorum_votes >= minimum_quorum
  AND for_votes > against_votes
  AND proof_is_anchored
  AND proof_hash_matches
  AND funds_available
  AND not_already_executed
```

### Invariant 2: No Vote Without Verified Identity

```
INVARIANT: For any call to DAOGovernance.castVote() or castVoteWithReason():
  identityGate.isVerified(msg.sender) == true

  If the voter is not SSI-verified, the transaction reverts.
```

**Proof:** The DAOGovernance contract inherits from Governor and overrides `_castVote()` to add the identity check. The NGORequestManager (used as IIdentityGate) maps DIDs to wallets with a one-to-one constraint.

### Invariant 3: Campaign Totals Are Monotonically Consistent

```
INVARIANT: For any campaign c:
  c.totalDisbursed <= c.totalRaised

  More funds cannot be disbursed than have been raised.
```

**Proof:** The `releaseFunds()` function checks `available = totalRaised - totalDisbursed` and reverts if `available < amount`. The `totalRaised` field only increases (via `donate()` and `donateERC20()`). The `totalDisbursed` field only increases (via `releaseFunds()`). No subtraction is ever performed on `totalRaised`.

### Invariant 4: No Double-Spend on Fund Releases

```
INVARIANT: For any proposalId:
  releaseFunds(proposalId) can execute at most once.
  proposalExecuted[proposalId] is set to true before the ETH transfer.
```

**Proof:** The `proposalExecuted` mapping is checked-then-set following the checks-effects-interactions pattern. The flag is set BEFORE the external call (`beneficiary.call{value: amount}("")`), preventing reentrancy exploitation. Additionally, the `nonReentrant` modifier from ReentrancyGuard provides defense-in-depth.

### Invariant 5: Only Governance Can Create/Modify Campaigns

```
INVARIANT:
  createCampaign() requires msg.sender == governance
  deactivateCampaign() requires msg.sender == governance
  whitelistToken() requires msg.sender == governance
```

**Proof:** All three functions use the `onlyGovernance` modifier.

---

## 2. Gas Cost Analysis (Polygon PoS Layer-2)

Benchmarked on Polygon Amoy testnet (chainId 80002). Gas prices on Polygon PoS average 30-50 gwei.

| Operation               | Gas Used | Cost at 40 gwei | USD Equivalent |
| ----------------------- | -------- | --------------- | -------------- |
| Create Campaign         | ~120,000 | 0.0048 MATIC    | ~$0.007        |
| Donate (native MATIC)   | ~52,000  | 0.00208 MATIC   | ~$0.003        |
| Donate (ERC-20)         | ~85,000  | 0.0034 MATIC    | ~$0.005        |
| Register Identity (SSI) | ~95,000  | 0.0038 MATIC    | ~$0.006        |
| Anchor Proof            | ~105,000 | 0.0042 MATIC    | ~$0.006        |
| Cast Vote               | ~78,000  | 0.00312 MATIC   | ~$0.005        |
| Cast Vote with Reason   | ~95,000  | 0.0038 MATIC    | ~$0.006        |
| Create Proposal         | ~250,000 | 0.01 MATIC      | ~$0.015        |
| Queue Proposal          | ~70,000  | 0.0028 MATIC    | ~$0.004        |
| Execute Proposal        | ~160,000 | 0.0064 MATIC    | ~$0.010        |
| Release Funds           | ~150,000 | 0.006 MATIC     | ~$0.009        |

### Full Campaign Lifecycle Cost

```
Scenario: 1 disaster campaign with 100 donors, 20 voters, 1 proof, 1 release

  Create campaign:     0.0048 MATIC
  100 donations:       0.208  MATIC
  Anchor proof:        0.0042 MATIC
  Create proposal:     0.01   MATIC
  20 votes:            0.0624 MATIC
  Queue proposal:      0.0028 MATIC
  Execute + release:   0.016  MATIC
  ─────────────────────────────────
  TOTAL:               ~0.31  MATIC (~$0.47)
```

**Comparison with Ethereum L1:** The same operations on Ethereum mainnet would cost approximately $150-300 at current gas prices. Polygon L2 reduces costs by 300-600x.

### Scalability Considerations

- **Storage Packing:** Campaign struct is packed into 2 storage slots (31 bytes for numeric fields + 1 slot for dynamic string).
- **Events Over Storage:** Donation history is stored as events (not mappings), saving ~20,000 gas per donation.
- **Batch Polling:** Backend indexes events in 1000-block batches, supporting high-throughput indexing.
- **Custom Errors:** Solidity custom errors save ~200 gas per revert vs string messages.
- **Calldata Parameters:** All external functions use `calldata` for string parameters, saving memory allocation costs.

---

## 3. Governance Attack Analysis

### Attack: Hostile Proposal Takeover

**Scenario:** Attacker creates a proposal to drain all funds from a campaign.

**Defenses:**

1. Proposal threshold: Must hold minimum voting power to create proposals (1 token on testnet, higher in production).
2. Quorum requirement: 10% of total voting power must participate.
3. Timelock delay: Approved proposals are queued for 24 hours (1 minute on testnet), allowing emergency cancellation.
4. Deployer retains CANCELLER role: Can veto malicious proposals during timelock window.

**Residual Risk:** If the deployer key is compromised AND the proposal passes quorum, the attack succeeds. Mitigation: Multi-sig deployer wallet in production.

### Attack: Flash Loan Governance

**Scenario:** Attacker borrows voting tokens via flash loan to pass a proposal in one block.

**Defense:** This attack is not applicable because voting power comes from SSI identity registration, not token balances. You cannot flash-loan a verified identity.

### Attack: Proposal Spam

**Scenario:** Attacker creates hundreds of proposals to overwhelm voters and hide a malicious one.

**Defense:** Proposal creation requires meeting the proposal threshold (minimum voting power). UI sorts by date and state, making it difficult to hide proposals.

---

## 4. Oracle Manipulation Analysis

### Attack: SSI Oracle Compromise

**Scenario:** Attacker compromises the oracle private key and registers unlimited Sybil identities.

**Impact:** Critical. Attacker gains unlimited voting power and can pass any proposal.

**Defenses:**

1. Oracle is a separate key from the deployer (configurable via `ORACLE_ADDRESS`).
2. Registration cooldown: newly registered identities have delayed voting power.
3. TimelockController provides a cancellation window.

**Proposed Mitigation:** Multi-oracle attestation system where k-of-n oracles must agree on identity verification.

### Attack: DID Replay

**Scenario:** Attacker reuses a revoked DID to re-register.

**Defense:** The `didToAddress` mapping enforces one-to-one DID-to-wallet binding. A revoked DID's mapping still exists, preventing re-registration with a different wallet.

---

## 5. Collusion Scenarios

### Scenario: NGO-Voter Collusion

**Description:** An NGO bribes verified voters to approve a fraudulent fund-release proposal.

**Attack Path:**

1. NGO performs minimal or no relief work.
2. NGO fabricates proof bundle with realistic-looking but fake evidence.
3. NGO pays 5 voters (out of 14 needed for quorum) to vote FOR.
4. Remaining honest voters abstain or are unaware of the proposal.
5. Proposal passes with rigged quorum.

**Defenses:**

- Proof verification card shows all evidence to voters (GPS, photos, invoices).
- Content hash verification detects any post-anchoring tampering.
- Reputation system tracks NGO behavior over time.
- Public transparency: all votes are on-chain, making collusion traceable.

**Residual Risk:** If the fake proof is high-quality (AI-generated geotagged photos with correct GPS), it may fool voters. Mitigation: Cross-reference GPS coordinates with satellite imagery data feeds.

### Scenario: Voter-Voter Collusion

**Description:** A group of voters agrees to always vote FOR each other's proposals.

**Defense:** Voting patterns are publicly visible on-chain. Anomaly detection (planned) can flag voters who always agree. Reputation scoring (implemented) tracks NGO performance.

---

## 6. Simulated Attack Demo: Sybil Voting Attempt

See [ADVERSARIAL_ATTACK_SCENARIO.md](ADVERSARIAL_ATTACK_SCENARIO.md) for the full walkthrough.

**Summary:**

- Attacker creates 15 Sybil wallets with fabricated DIDs.
- Registers all 15 as verified voters.
- Submits fraudulent proposal with fake IPFS proof.
- Sybil bloc votes FOR, meeting quorum.
- **The protocol fails** because the dual-gate mechanism passes (attacker controls both gates).
- **Proposed mitigation:** Multi-oracle attestation, registration cooldowns, anomaly detection, and stake slashing.

**This demonstrates the mandatory requirement:** "Teams must demonstrate at least one adversarial scenario where the protocol fails and propose mitigation."

---

## 7. Fund Traceability Metric

### % of Funds Traceable End-to-End: 100%

Every state transition emits indexed on-chain events:

| Event             | Data Captured                                                  |
| ----------------- | -------------------------------------------------------------- |
| `CampaignCreated` | Campaign ID, disaster tag, timestamp                           |
| `Donated`         | Campaign ID, donor address, amount, anonymous flag             |
| `DonatedERC20`    | Campaign ID, donor, token address, amount                      |
| `ProofAnchored`   | Proposal ID, IPFS CID, content hash, submitter                 |
| `VoteCast`        | Proposal ID, voter address, support type, weight, reason       |
| `ProposalCreated` | Proposal ID, proposer, targets, values, calldatas, description |
| `FundsReleased`   | Campaign ID, proposal ID, beneficiary, amount                  |

**Verification:** Any donation can be traced through the complete lifecycle:

```
Donor Wallet (0x742d...)
   donates 500 MATIC to Campaign #1
DonationManager escrow holds 500 MATIC
   |
NGO uploads proof to IPFS (QmW2WQ...)
   |
ProofRegistry anchors hash on-chain
   |
DAO proposal #1001 passes with 3500 FOR / 200 AGAINST
   |
TimelockController releases 1200 MATIC to NGO (0xd8dA...)
   |
All events queryable via Fund Tracker or Polygonscan
```

### Resistance to Fake DAO Participants

| Metric                | Value                                      |
| --------------------- | ------------------------------------------ |
| Identity system       | SSI-based, oracle-verified DIDs            |
| DID-to-wallet binding | One-to-one (enforced on-chain)             |
| Registration cooldown | Configurable delay before voting           |
| Quorum threshold      | 10% of total voting power                  |
| Timelock delay        | 24 hours (1 minute on testnet)             |
| Emergency veto        | Deployer retains CANCELLER role            |
| Attack demo           | Interactive Sybil attack on /security page |
