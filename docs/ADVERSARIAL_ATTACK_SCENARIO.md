# ReliefChain — Adversarial Attack Scenario: Sybil Attack on Proof Approval

**Document Type:** Hackathon Demonstration — Simulated Attack Walkthrough
**Platform:** ReliefChain (Polygon PoS)
**Attack Class:** Sybil Attack on DAO Governance
**Date:** April 4, 2026

---

## Scenario Summary

A malicious user creates multiple wallets to register fake identities through the IdentityGate contract. These Sybil wallets are then used to approve a fraudulent NGO proof submission, bypassing the 1-person-1-vote governance model and extracting escrowed disaster relief funds.

---

## 1. Attack Setup

The attacker prepares the infrastructure needed to execute the Sybil attack before any on-chain interaction.

```mermaid
flowchart TD
    A["Attacker identifies ReliefChain\n120 verified voters\n50,000 MATIC in escrow"] --> B["Generates 15 fresh\nEthereum wallets\n(Wallet_1 ... Wallet_15)"]
    B --> C["Fabricates 15 unique DIDs\ndid:key:z6Mk_fake_01\nthrough did:key:z6Mk_fake_15"]
    C --> D{"How to get valid\noracle attestations?"}
    D -->|"Path A"| E["Compromises 2-of-3\noracle multi-sig keys\nvia social engineering"]
    D -->|"Path B"| F["Colludes with corrupt\nVC issuer to produce\n15 fake credentials"]
    E --> G["Generates 15 valid\nEIP-712 attestations\nbinding fake DIDs to wallets"]
    F --> G
    G --> H["Prepares a fraudulent\nNGO proof bundle:\n- AI-generated geotagged photos\n- Fabricated invoices\n- Forged beneficiary lists"]
    H --> I["Pins fake proof to IPFS\nvia Pinata, receives valid CID"]
    I --> J["Attack infrastructure ready\n15 wallets + attestations\n+ fake proof CID"]

    style A fill:#1a1a2e,stroke:#e94560,color:#fff
    style J fill:#1a1a2e,stroke:#e94560,color:#fff
    style D fill:#0f3460,stroke:#e94560,color:#fff
```

**Attacker's inventory at this stage:**

| Asset               | Count        | Purpose                                            |
| ------------------- | ------------ | -------------------------------------------------- |
| Fresh wallets       | 15           | Sybil voter accounts                               |
| Fabricated DIDs     | 15           | One unique DID per wallet                          |
| Oracle attestations | 15           | Valid EIP-712 signatures for registration          |
| Fake proof bundle   | 1            | IPFS-pinned fraudulent evidence                    |
| Funding             | ~0.075 MATIC | Gas for 15 registrations (~$0.005 each on Polygon) |

---

## 2. Attack Execution

The attacker registers the Sybil identities, submits the fraudulent proposal, and uses the Sybil bloc to force approval.

```mermaid
flowchart TD
    subgraph PH1["PHASE 1 — Sybil Identity Registration (Days 1-7)"]
        R1["Day 1-2: Register Wallet_1 through Wallet_5\nIdentityGate.register(didHash, wallet, sig, nonce, expiry)"]
        R2["Day 3-4: Register Wallet_6 through Wallet_10"]
        R3["Day 5-7: Register Wallet_11 through Wallet_15"]
        R1 --> R2 --> R3
        R3 --> VC["Voter pool grows:\n120 legitimate + 15 Sybil = 135 total\n10% quorum = 14 votes needed"]
    end

    subgraph PH2["PHASE 2 — Fraudulent Proposal Submission (Day 8)"]
        VC --> PS["Wallet_1 (acting as NGO) calls\nProofRegistry.anchorProof(\n  proposalId, fakeCID, fakeHash\n)"]
        PS --> PP["Wallet_1 calls\nGovernorRelief.propose(\n  releaseFunds(campaign, proposalId,\n  attackerBeneficiary, 40000 MATIC)\n)\nDescription: 'Emergency relief for\nAssam flood zone — Batch 7'"]
    end

    subgraph PH3["PHASE 3 — Coordinated Sybil Voting (Days 9-10)"]
        PP --> VD["1-day voting delay passes"]
        VD --> V1["All 15 Sybil wallets call\nGovernorRelief.castVote(proposalId, FOR)"]
        V1 --> QC{"Quorum check:\n15 votes >= 14 required?"}
        QC -->|"Yes"| PASS["Proposal status: SUCCEEDED\nQueued in TimelockController"]
    end

    subgraph PH4["PHASE 4 — Fund Extraction (Day 11-12)"]
        PASS --> TL["24-hour timelock delay passes\nNo guardian veto exists"]
        TL --> EX["Anyone calls execute()\nTimelockController forwards to ReliefVault"]
        EX --> REL["ReliefVault.releaseFunds() executes:\n- Gate 1: msg.sender == timelock (PASS)\n- Gate 2: proofRegistry.isAnchored (PASS)\n- Gate 2b: contentHash matches (PASS)"]
        REL --> DRAIN["40,000 MATIC transferred\nto attacker's beneficiary address"]
        DRAIN --> LAUNDER["Funds bridged off Polygon\nand mixed via Tornado-like service"]
    end

    style PH1 fill:#0d1117,stroke:#58a6ff,color:#c9d1d9
    style PH2 fill:#0d1117,stroke:#f0883e,color:#c9d1d9
    style PH3 fill:#0d1117,stroke:#e94560,color:#c9d1d9
    style PH4 fill:#0d1117,stroke:#da3633,color:#c9d1d9
    style DRAIN fill:#3b0a0a,stroke:#da3633,color:#fff
```

---

## 3. How the System Initially Fails

Each defense layer is individually bypassed because the Sybil identities satisfy the on-chain requirements.

```mermaid
flowchart LR
    subgraph GATES["DUAL-GATE RELEASE MECHANISM"]
        direction TB
        G1["Gate 1: Governance Approval\nGovernorRelief quorum + majority"]
        G2["Gate 2: Proof Verification\nProofRegistry.isAnchored()"]
        G1 --> BOTH["Both gates satisfied"]
        G2 --> BOTH
        BOTH --> RELEASE["releaseFunds() executes"]
    end

    subgraph FAIL["WHY EACH DEFENSE FAILS"]
        direction TB
        F1["SSI Verification\nOracle compromised, so fake\nattestations pass signature check"]
        F2["DID Uniqueness\nEach Sybil uses a unique\nfabricated DID hash"]
        F3["1-Person-1-Vote\nCorrectly enforced, but each\nSybil person gets 1 vote"]
        F4["10% Quorum\n15 Sybil votes exceed\nthe 14-vote threshold"]
        F5["24h Timelock\nNo automated monitoring\nor guardian veto configured"]
        F6["Human Proof Review\nHonest voters outnumbered\n15 FOR vs ~3 AGAINST"]
        F7["IPFS Content Addressing\nCID is valid for the fake\ncontent; hash matches"]
    end

    F1 -.->|"bypassed"| G1
    F2 -.->|"bypassed"| G1
    F3 -.->|"bypassed"| G1
    F4 -.->|"bypassed"| G1
    F5 -.->|"bypassed"| G1
    F6 -.->|"bypassed"| G1
    F7 -.->|"bypassed"| G2

    style GATES fill:#0d1117,stroke:#da3633,color:#c9d1d9
    style FAIL fill:#0d1117,stroke:#f0883e,color:#c9d1d9
    style RELEASE fill:#3b0a0a,stroke:#da3633,color:#fff
```

**Root cause:** The identity layer (oracle) is the single trust anchor. When it is compromised, all downstream defenses that depend on "verified identity" collapse.

---

## 4. Observed Consequences

```mermaid
flowchart TD
    ATK["Successful Sybil Attack"] --> FIN["FINANCIAL IMPACT\n40,000 MATIC (~$32,000) stolen\nfrom disaster relief escrow"]
    ATK --> TRUST["TRUST DESTRUCTION\nDonors lose confidence\nin the protocol"]
    ATK --> VICT["VICTIM HARM\nActual flood victims in Assam\ndo not receive relief"]
    ATK --> AUDIT["AUDIT POLLUTION\nOn-chain records show a\n'successful' disbursement\nthat never delivered aid"]
    ATK --> CONTAM["SYBIL CONTAMINATION\n15 fake identities persist\nin IdentityGate registry"]
    ATK --> GOV["GOVERNANCE EROSION\nHonest voters are\ndemoralized; voter turnout\ndrops further"]

    FIN --> CASCADE["CASCADING EFFECT\nFuture proposals face\nskepticism even when legitimate"]
    TRUST --> CASCADE
    VICT --> CASCADE
    GOV --> CASCADE

    style ATK fill:#3b0a0a,stroke:#da3633,color:#fff
    style CASCADE fill:#1a1a2e,stroke:#e94560,color:#fff
```

**Impact summary:**

| Dimension    | Consequence                                                |
| ------------ | ---------------------------------------------------------- |
| Financial    | 40,000 MATIC drained from campaign escrow                  |
| Humanitarian | Disaster victims do not receive allocated relief           |
| Governance   | 15 Sybil identities remain active, enabling repeat attacks |
| Reputation   | Protocol credibility destroyed for donors and partners     |
| Legal        | Potential regulatory scrutiny for fund mismanagement       |

---

## 5. Detection Mechanism

Even though the initial attack succeeds, post-attack analysis reveals detectable anomalies.

```mermaid
flowchart TD
    subgraph ONCHAIN["ON-CHAIN DETECTION SIGNALS"]
        D1["Registration spike:\n15 new identities in 7 days\nvs historical avg of 2/week"]
        D2["Voting bloc:\nAll 15 new wallets vote\nidentically on same proposal"]
        D3["Wallet age:\nAll 15 wallets created\nwithin the same week"]
        D4["Zero donation history:\nNone of the 15 wallets\never called donate()"]
        D5["Single-proposal activity:\n15 wallets only voted on\nthis one proposal, then went silent"]
    end

    subgraph OFFCHAIN["OFF-CHAIN DETECTION SIGNALS"]
        D6["IP clustering:\nRegistrations originate from\n3 IP addresses (VPN endpoints)"]
        D7["Timing correlation:\nAll 15 votes cast within\na 12-minute window"]
        D8["Credential issuer audit:\nThe 15 VCs trace back to\nthe same compromised issuer"]
    end

    D1 --> ALERT["ANOMALY DETECTION\nSCORING ENGINE"]
    D2 --> ALERT
    D3 --> ALERT
    D4 --> ALERT
    D5 --> ALERT
    D6 --> ALERT
    D7 --> ALERT
    D8 --> ALERT

    ALERT --> FLAG["Flag proposal and\nSybil wallet cluster\nfor DAO review"]
    FLAG --> ACTION{"DAO Response"}
    ACTION -->|"Revoke"| REV["IdentityGate.revoke()\ncalled on all 15 wallets"]
    ACTION -->|"Rotate oracle"| ROT["updateOracle() proposal\nto replace compromised keys"]
    ACTION -->|"Pause"| PAU["Emergency pause on\nnew registrations"]

    style ONCHAIN fill:#0d1117,stroke:#58a6ff,color:#c9d1d9
    style OFFCHAIN fill:#0d1117,stroke:#58a6ff,color:#c9d1d9
    style ALERT fill:#1a1a2e,stroke:#f0883e,color:#fff
```

**Detection timeline (post-mortem):**

| Signal                   | When detectable           | Automated?                    |
| ------------------------ | ------------------------- | ----------------------------- |
| Registration rate spike  | During Phase 1 (Day 1-7)  | Yes, with rate monitoring     |
| Identical voting pattern | During Phase 3 (Day 9-10) | Yes, with vote analysis bot   |
| Wallet age correlation   | During Phase 3            | Yes, with on-chain heuristics |
| Zero donation history    | During Phase 3            | Yes, with eligibility checks  |
| IP clustering            | During Phase 1            | Yes, with backend logging     |

---

## 6. Mitigation Strategy Using Self-Sovereign Identity (SSI)

The core defense against Sybil attacks is a hardened SSI verification pipeline that makes it economically and logistically infeasible to fabricate identities at scale.

```mermaid
flowchart TD
    subgraph CURRENT["CURRENT SSI FLOW (VULNERABLE)"]
        direction LR
        CA["Attacker presents\nfake VC to backend"] --> CB["Backend verifies\nissuer signature\n(valid, issuer is compromised)"]
        CB --> CC["Oracle signs\nEIP-712 attestation"]
        CC --> CD["IdentityGate.register()\nsucceeds"]
    end

    subgraph HARDENED["HARDENED SSI FLOW (MITIGATED)"]
        direction TB
        H1["Applicant presents VC\nfrom approved issuer"]
        H1 --> H2{"Tier 1: Automated\nCredential Checks"}
        H2 -->|"Issuer DID in\napproved registry?"| H3{"Tier 2: Revocation\nStatus Check"}
        H3 -->|"Credential not\nrevoked?"| H4{"Tier 3: Liveness\nVerification"}
        H4 -->|"Biometric / video\nchallenge passed?"| H5{"Tier 4: Cross-Reference\nwith Existing DIDs"}
        H5 -->|"No duplicate\nbiometric match?"| H6["Oracle multi-sig\nsigns attestation\n(2-of-3 independent orgs)"]
        H6 --> H7["IdentityGate.register()"]
        H7 --> H8["7-day cooling-off period\n(PROVISIONAL status)"]
        H8 --> H9["Full voting rights\nactivated after cooldown"]

        H2 -->|"No"| REJ1["REJECTED"]
        H3 -->|"Revoked"| REJ2["REJECTED"]
        H4 -->|"Failed"| REJ3["REJECTED"]
        H5 -->|"Duplicate found"| REJ4["REJECTED +\nflagged for investigation"]
    end

    style CURRENT fill:#3b0a0a,stroke:#da3633,color:#c9d1d9
    style HARDENED fill:#0d1117,stroke:#3fb950,color:#c9d1d9
    style REJ1 fill:#3b0a0a,stroke:#da3633,color:#fff
    style REJ2 fill:#3b0a0a,stroke:#da3633,color:#fff
    style REJ3 fill:#3b0a0a,stroke:#da3633,color:#fff
    style REJ4 fill:#3b0a0a,stroke:#da3633,color:#fff
    style H9 fill:#0a3b0a,stroke:#3fb950,color:#fff
```

**SSI hardening measures:**

| Layer                 | Measure                                            | Sybil resistance gain                                  |
| --------------------- | -------------------------------------------------- | ------------------------------------------------------ |
| Issuer registry       | Only DAO-approved issuer DIDs accepted             | Attacker cannot use a rogue issuer                     |
| Revocation checking   | Real-time check against issuer's revocation list   | Stolen/expired credentials rejected                    |
| Liveness verification | Biometric or video challenge during registration   | Cannot register without a real human present           |
| Cross-reference       | Biometric deduplication across all registered DIDs | Same person cannot register twice under different DIDs |
| Oracle independence   | 3 keyholders from 3 separate organizations         | Bribing 2-of-3 requires compromising 2 orgs            |
| Cooling-off period    | 7-day delay before voting rights activate          | Gives community time to detect anomalies               |

---

## 7. Additional Safeguards

Three economic and behavioral gates layered on top of SSI to create defense-in-depth.

### 7.1 Wallet Age Requirement

```mermaid
flowchart LR
    W1["Wallet submits\nIdentityGate.register()"] --> W2{"Wallet age\n>= 30 days?"}
    W2 -->|"Yes"| W3["Registration proceeds\nto SSI verification"]
    W2 -->|"No"| W4["REJECTED\n'Wallet too new.\nMust be at least 30 days old.'"]

    W3 --> W5{"Wallet has >= 5\non-chain transactions?"}
    W5 -->|"Yes"| W6["Passes activity\nthreshold check"]
    W5 -->|"No"| W7["REJECTED\n'Insufficient wallet history.'"]

    style W4 fill:#3b0a0a,stroke:#da3633,color:#fff
    style W7 fill:#3b0a0a,stroke:#da3633,color:#fff
    style W6 fill:#0a3b0a,stroke:#3fb950,color:#fff
```

**Why it works:** Creating 15 wallets that are each at least 30 days old with organic transaction history requires the attacker to plan a month in advance and spend gas maintaining fake activity.

### 7.2 Staking Requirement

```mermaid
flowchart TD
    S1["Voter wants to cast vote\non proposal"] --> S2["Must stake 50 MATIC\n(locked for voting period\n+ 48h dispute window)"]
    S2 --> S3["GovernorRelief.castVote()\nwith stake deposit"]
    S3 --> S4{"Proposal outcome\nafter execution"}
    S4 -->|"No dispute filed"| S5["Stake returned\nafter dispute window"]
    S4 -->|"Fraud proven\nvia dispute"| S6{"Did voter\nvote FOR?"}
    S6 -->|"Yes"| S7["Stake SLASHED\n50 MATIC sent to\ndispute resolution pool"]
    S6 -->|"No"| S8["Stake returned\n+ bonus from slash pool"]

    style S7 fill:#3b0a0a,stroke:#da3633,color:#fff
    style S8 fill:#0a3b0a,stroke:#3fb950,color:#fff
```

**Why it works:** The attacker must lock 15 x 50 = 750 MATIC to vote with all Sybil wallets. If the fraud is detected, the attacker loses the entire 750 MATIC stake on top of the attack cost.

### 7.3 Minimum Donation Threshold

```mermaid
flowchart TD
    DT1["Wallet attempts to\nregister as voter"] --> DT2{"Has wallet donated\n>= 10 MATIC to any\nactive campaign?"}
    DT2 -->|"Yes"| DT3["Voter registration\nproceeds"]
    DT2 -->|"No"| DT4["REJECTED\n'Must donate at least\n10 MATIC to be eligible\nfor governance voting.'"]

    DT3 --> DT5["Voting weight = 1\n(1-person-1-vote maintained)\nDonation acts as skin-in-the-game"]

    style DT4 fill:#3b0a0a,stroke:#da3633,color:#fff
    style DT5 fill:#0a3b0a,stroke:#3fb950,color:#fff
```

**Why it works:** The attacker must donate 15 x 10 = 150 MATIC just to make all Sybil wallets eligible to vote. This money goes into the relief fund (irrecoverable), raising the capital cost of the attack significantly.

### Combined Safeguard Cost Analysis

```mermaid
flowchart LR
    subgraph BEFORE["BEFORE SAFEGUARDS"]
        B1["Attack cost:\n~0.075 MATIC\n(gas for 15 registrations)"]
        B2["Time required:\n~7 days"]
        B3["Potential gain:\n40,000 MATIC"]
    end

    subgraph AFTER["AFTER SAFEGUARDS"]
        A1["Attack cost:\n150 MATIC donations\n+ 750 MATIC stake\n+ 30+ days of wallet aging\n+ gas fees"]
        A2["Time required:\n~60+ days\n(30-day wallet age\n+ 7-day cooldown\n+ voting period)"]
        A3["Risk of loss:\n750 MATIC slashed\nif fraud detected\n+ 150 MATIC irrecoverable"]
    end

    BEFORE -->|"Safeguards\napplied"| AFTER

    style BEFORE fill:#3b0a0a,stroke:#da3633,color:#c9d1d9
    style AFTER fill:#0a3b0a,stroke:#3fb950,color:#c9d1d9
```

| Factor           | Before safeguards   | After safeguards                                    |
| ---------------- | ------------------- | --------------------------------------------------- |
| Capital cost     | ~0.075 MATIC        | 900+ MATIC (donations + stakes)                     |
| Time investment  | ~7 days             | 60+ days                                            |
| Reversibility    | Low risk            | 750 MATIC at risk of slashing                       |
| Detection window | 24h (timelock only) | 30+ day wallet aging + 7-day cooldown + 48h dispute |

---

## 8. End-to-End Demonstration Flow (Hackathon Walkthrough)

A step-by-step narrative for live demonstration.

```mermaid
flowchart TD
    subgraph DEMO1["STEP 1 — Show the Vulnerability"]
        D1A["Open ReliefChain dashboard\nShow: 120 voters, 50K MATIC in escrow"]
        D1B["Generate 15 wallets using script\n'npx hardhat run scripts/generate-sybil-wallets.js'"]
        D1C["Register all 15 via IdentityGate\nShow: voter count rises to 135"]
        D1A --> D1B --> D1C
    end

    subgraph DEMO2["STEP 2 — Execute the Attack"]
        D2A["Submit fraudulent proof to IPFS\nShow: valid CID returned"]
        D2B["Create malicious proposal on GovernorRelief\nShow: proposal appears in UI"]
        D2C["Cast 15 FOR votes from Sybil wallets\nShow: proposal passes quorum"]
        D2D["Execute after timelock\nShow: 40K MATIC transferred"]
        D2A --> D2B --> D2C --> D2D
    end

    subgraph DEMO3["STEP 3 — Show the Failure"]
        D3A["Highlight: every gate passed\nGovernance: PASSED\nProof: ANCHORED"]
        D3B["Show: on-chain record looks legitimate\nNo warnings, no alerts"]
        D3C["Show: funds are gone\nReliefVault balance decreased"]
        D3A --> D3B --> D3C
    end

    subgraph DEMO4["STEP 4 — Activate Detection"]
        D4A["Run anomaly detection script\nFlag: registration spike detected"]
        D4B["Show: voting pattern analysis\nAll 15 wallets voted identically"]
        D4C["Show: wallet age analysis\nAll 15 wallets < 7 days old"]
        D4A --> D4B --> D4C
    end

    subgraph DEMO5["STEP 5 — Deploy Mitigations"]
        D5A["Enable hardened SSI pipeline\nAdd liveness check + biometric dedup"]
        D5B["Deploy wallet age gate\n30-day minimum enforced"]
        D5C["Deploy staking requirement\n50 MATIC per vote"]
        D5D["Deploy donation threshold\n10 MATIC minimum"]
        D5A --> D5B --> D5C --> D5D
    end

    subgraph DEMO6["STEP 6 — Replay Attack (Blocked)"]
        D6A["Attempt to register 15 new Sybil wallets"]
        D6B["Gate 1: Wallet age check\nREJECTED — wallets too new"]
        D6C["Gate 2: Donation threshold\nREJECTED — no donations"]
        D6D["Gate 3: Liveness verification\nREJECTED — Same biometric detected"]
        D6E["Show: attack is now\neconomically and logistically infeasible"]
        D6A --> D6B --> D6C --> D6D --> D6E
    end

    DEMO1 --> DEMO2 --> DEMO3 --> DEMO4 --> DEMO5 --> DEMO6

    style DEMO1 fill:#0d1117,stroke:#58a6ff,color:#c9d1d9
    style DEMO2 fill:#0d1117,stroke:#f0883e,color:#c9d1d9
    style DEMO3 fill:#0d1117,stroke:#da3633,color:#c9d1d9
    style DEMO4 fill:#0d1117,stroke:#d29922,color:#c9d1d9
    style DEMO5 fill:#0d1117,stroke:#3fb950,color:#c9d1d9
    style DEMO6 fill:#0d1117,stroke:#3fb950,color:#c9d1d9
```

---

## 9. Key Talking Points for Presentation

1. **The problem is real:** Sybil attacks on DAO governance are the single most critical threat to any on-chain fund management system. A total attack cost of less than $1 can drain the entire escrow.

2. **Code alone is not enough:** ReliefChain's dual-gate mechanism (governance + proof) is cryptographically sound, but both gates fail when the identity layer is compromised. Security requires defense-in-depth across identity, economics, and time.

3. **SSI is the foundation, not the complete solution:** Verifiable Credentials prevent casual impersonation, but a compromised issuer or oracle collapses the entire trust chain. Liveness verification and biometric deduplication close this gap.

4. **Economic barriers change the calculus:** Wallet aging (30 days), staking (50 MATIC per vote), and donation thresholds (10 MATIC) increase the attack cost from 0.075 MATIC to 900+ MATIC and the time investment from 7 days to 60+ days.

5. **Detection must be automated:** On-chain anomaly detection (registration spikes, voting pattern analysis, wallet age clustering) can flag attacks during the timelock window, enabling guardian veto before funds are extracted.

---

## References

- [THREAT_MODEL.md](THREAT_MODEL.md) — Sections T-02 (Sybil Attacks) and T-03 (Oracle Manipulation)
- [ARCHITECTURE.md](ARCHITECTURE.md) — SSI-Based Identity Verification (Section 5)
- [SMART_CONTRACT_SPEC.md](SMART_CONTRACT_SPEC.md) — IdentityGate interface and DAO Voting Logic
