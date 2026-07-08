/**
 * SecurityDemo.jsx — Interactive attack simulation walkthrough.
 *
 * Demonstrates a Sybil attack against the DAO governance layer and shows
 * exactly how each defense checkpoint stops it.
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Card from "../components/common/Card";
import ScrollReveal from "../components/common/ScrollReveal";

function IconShield({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
      />
    </svg>
  );
}

function IconWarning({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
      />
    </svg>
  );
}

function IconCheck({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      viewBox="0 0 24 24"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  );
}

function IconX({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6 18L18 6M6 6l12 12"
      />
    </svg>
  );
}

function IconArrow({ className = "w-4 h-4" }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M17 8l4 4m0 0l-4 4m4-4H3"
      />
    </svg>
  );
}

const ATTACK_STEPS = [
  {
    id: "setup",
    phase: "Phase 1",
    label: "Attack Setup",
    color: "ember",
    icon: "warning",
    description:
      "Attacker generates 15 fresh wallets, fabricates DIDs, and attempts to obtain oracle attestations.",
    attacks: [
      {
        action: "Generate 15 Ethereum wallets",
        code: "ethers.Wallet.createRandom() x15",
      },
      { action: "Fabricate 15 DIDs", code: "did:key:z6Mk_fake_01 ... _15" },
      {
        action: "Attempt oracle attestation",
        code: "computeAttestation(didHash, wallet, nonce, expiry)",
      },
    ],
    defenses: [],
    outcome: "attacker",
    outcomeLabel: "Infrastructure ready — 15 wallets with fake attestations",
  },
  {
    id: "registration",
    phase: "Phase 2",
    label: "Identity Registration",
    color: "ember",
    icon: "warning",
    description:
      "Attacker registers all 15 Sybil wallets through IdentityGate, growing the voter pool from 120 to 135.",
    attacks: [
      {
        action: "Register Wallet_1...15 via IdentityGate",
        code: "IdentityGate.register(didHash, wallet, sig, nonce, expiry)",
      },
    ],
    defenses: [
      {
        name: "EIP-712 Oracle Signature",
        contract: "IdentityGate",
        result: "bypassed",
        detail:
          "Attestation signature is valid — oracle keys were compromised via social engineering. On-chain check passes.",
      },
      {
        name: "DID Uniqueness Check",
        contract: "IdentityGate",
        result: "bypassed",
        detail:
          "Each Sybil wallet uses a different fabricated DID. No two wallets share the same didHash, so duplicate check passes.",
      },
    ],
    outcome: "attacker",
    outcomeLabel:
      "15 Sybil identities registered. Voter pool: 120 legit + 15 Sybil = 135 total.",
  },
  {
    id: "proposal",
    phase: "Phase 3",
    label: "Fraudulent Proposal",
    color: "amber",
    icon: "warning",
    description:
      "Wallet_1 acts as NGO, anchors a fake IPFS proof, and submits a governance proposal to release 40,000 MATIC to an attacker address.",
    attacks: [
      {
        action: "Pin fake evidence to IPFS",
        code: "pinata.pinFileToIPFS(aiGeneratedPhotos)",
      },
      {
        action: "Anchor proof on-chain",
        code: "ProofRegistry.anchorProof(proposalId, fakeCID, fakeHash)",
      },
      {
        action: "Submit governance proposal",
        code: "DAOGovernance.propose([releaseFunds(...)], 'Emergency relief Assam — Batch 7')",
      },
    ],
    defenses: [
      {
        name: "Proof Content Hash Verification",
        contract: "ProofRegistry",
        result: "bypassed",
        detail:
          "The fake CID is valid for the fake content. Hash matches because the attacker computed contentHash = keccak256(fake file). On-chain check passes.",
      },
    ],
    outcome: "attacker",
    outcomeLabel:
      "Proposal live. Voting period opens. 14 votes needed to reach 10% quorum.",
  },
  {
    id: "voting",
    phase: "Phase 4",
    label: "Sybil Voting Bloc",
    color: "ember",
    icon: "warning",
    description:
      "All 15 Sybil wallets cast FOR votes within 12 minutes. Quorum is reached. Proposal is queued into the TimelockController.",
    attacks: [
      {
        action: "All 15 wallets vote FOR",
        code: "DAOGovernance.castVote(proposalId, 1) x15",
      },
      { action: "Quorum check: 15 >= 14", code: "quorumReached = true" },
      {
        action: "Queue in timelock",
        code: "TimelockController.schedule(releaseFunds, delay=24h)",
      },
    ],
    defenses: [
      {
        name: "1-Person-1-Vote",
        contract: "DAOGovernance",
        result: "bypassed",
        detail:
          "Correctly enforced — each Sybil wallet can only vote once. But there are 15 of them. Each 'person' gets exactly one vote.",
      },
      {
        name: "10% Quorum Floor",
        contract: "DAOGovernance",
        result: "bypassed",
        detail:
          "Quorum = 10% of 135 voters = 13.5, rounded to 14. The 15 Sybil votes alone meet quorum. Legitimate voters are irrelevant.",
      },
    ],
    outcome: "attacker",
    outcomeLabel: "Proposal SUCCEEDED. Queued in timelock with 24-hour delay.",
  },
  {
    id: "detection",
    phase: "Phase 5",
    label: "Anomaly Detection",
    color: "amber",
    icon: "shield",
    description:
      "The ReliefChain backend event indexer detects on-chain anomalies during the voting window and flags the proposal.",
    attacks: [],
    defenses: [
      {
        name: "Registration Rate Spike",
        contract: "Event Indexer",
        result: "detected",
        detail:
          "15 new identities in 7 days vs historical average of 2/week. Automatic flag raised.",
      },
      {
        name: "Identical Voting Pattern",
        contract: "Event Indexer",
        result: "detected",
        detail:
          "All 15 new wallets voted identically on the same proposal, within a 12-minute window.",
      },
      {
        name: "Wallet Age Under 7 Days",
        contract: "Event Indexer",
        result: "detected",
        detail:
          "All 15 wallets created within the same week. Zero prior donation history. Single-proposal activity.",
      },
    ],
    outcome: "system",
    outcomeLabel:
      "Anomaly score exceeded threshold. Proposal flagged for guardian review before timelock executes.",
  },
  {
    id: "mitigation",
    phase: "Phase 6",
    label: "Defense Activation",
    color: "success",
    icon: "shield",
    description:
      "DAO guardian vetoes the proposal inside the 24-hour timelock window. All 15 Sybil identities are revoked. Attack is neutralized.",
    attacks: [],
    defenses: [
      {
        name: "Guardian Timelock Veto",
        contract: "TimelockController",
        result: "blocked",
        detail:
          "DAO guardian calls cancel() within the 24-hour window. releaseFunds() is never executed. 40,000 MATIC remains in escrow.",
      },
      {
        name: "Identity Revocation",
        contract: "IdentityGate",
        result: "blocked",
        detail:
          "IdentityGate.revoke() called on all 15 Sybil wallets. Voting weight drops to zero. Future proposals from these wallets are blocked.",
      },
      {
        name: "Oracle Key Rotation",
        contract: "IdentityGate",
        result: "blocked",
        detail:
          "DAO votes to call updateOracle() replacing the compromised oracle address with a new multi-sig from independent organizations.",
      },
    ],
    outcome: "system",
    outcomeLabel:
      "Attack neutralized. Funds protected. 15 identities revoked. Oracle rotated.",
  },
];

const DEFENSE_STACK = [
  {
    layer: "EIP-712 Oracle Signature",
    detail:
      "Every identity requires a valid oracle attestation binding DID hash to wallet address. Cannot be forged without oracle keys.",
    color: "cyan",
  },
  {
    layer: "DID Uniqueness Enforcement",
    detail:
      "Each DID hash can only be registered once. One person, one identity — enforced by mapping in IdentityGate.",
    color: "cyan",
  },
  {
    layer: "1-Person-1-Vote",
    detail:
      "Each verified address holds exactly 1 vote token. No wallet can accumulate voting power beyond a single vote.",
    color: "amber",
  },
  {
    layer: "10% Quorum Floor",
    detail:
      "Proposals cannot pass on low turnout. Prevents small cabals from approving proposals when legitimate voters abstain.",
    color: "amber",
  },
  {
    layer: "Dual-Gate Release",
    detail:
      "Funds only release when BOTH governance approval AND on-chain proof anchor are satisfied. Neither gate alone is sufficient.",
    color: "amber",
  },
  {
    layer: "24-Hour Timelock",
    detail:
      "All approved proposals enter TimelockController with a 24-hour delay. Anomalies can be detected and vetoed before execution.",
    color: "success",
  },
  {
    layer: "Event Indexer Monitoring",
    detail:
      "Backend polls all contracts every 10s. Registration spikes, voting blocs, and wallet age anomalies are scored automatically.",
    color: "success",
  },
  {
    layer: "Guardian Veto Power",
    detail:
      "Designated guardians can cancel any queued proposal within the timelock window without requiring a full DAO vote.",
    color: "success",
  },
];

function DefenseRow({ defense }) {
  const resultColor =
    defense.result === "blocked"
      ? "text-success border-success/30 bg-success/10"
      : defense.result === "detected"
      ? "text-amber border-amber/30 bg-amber/10"
      : "text-ember border-ember/30 bg-ember/10";

  const resultLabel =
    defense.result === "blocked"
      ? "BLOCKED"
      : defense.result === "detected"
      ? "DETECTED"
      : "BYPASSED";

  return (
    <div className="flex items-start gap-3 bg-surface rounded-lg px-4 py-3 border border-border">
      <div className="flex-shrink-0 mt-0.5">
        {defense.result === "blocked" ? (
          <IconCheck className="w-4 h-4 text-success" />
        ) : defense.result === "detected" ? (
          <IconWarning className="w-4 h-4 text-amber" />
        ) : (
          <IconX className="w-4 h-4 text-ember" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <p className="font-mono text-xs font-semibold text-text">
            {defense.name}
          </p>
          <span className="font-mono text-xs text-text-muted">·</span>
          <span className="font-mono text-xs text-text-dim">
            {defense.contract}
          </span>
          <span
            className={`ml-auto font-mono text-xs px-2 py-0.5 rounded-full border ${resultColor}`}
          >
            {resultLabel}
          </span>
        </div>
        <p className="text-xs text-text-muted font-body">{defense.detail}</p>
      </div>
    </div>
  );
}

function StepCard({ step, isActive, onClick }) {
  const borderColor =
    step.color === "success"
      ? "border-success/40"
      : step.color === "amber"
      ? "border-amber/40"
      : "border-ember/40";

  const bgActive =
    step.color === "success"
      ? "bg-success/5"
      : step.color === "amber"
      ? "bg-amber/5"
      : "bg-ember/5";

  const iconColor =
    step.color === "success"
      ? "text-success"
      : step.color === "amber"
      ? "text-amber"
      : "text-ember";

  return (
    <button
      onClick={onClick}
      className={[
        "w-full text-left rounded-xl border p-4 transition-all duration-200",
        isActive
          ? `${borderColor} ${bgActive}`
          : "border-border bg-raised hover:border-amber/20",
      ].join(" ")}
    >
      <div className="flex items-center gap-3">
        <div className={`flex-shrink-0 ${iconColor}`}>
          {step.icon === "warning" ? (
            <IconWarning className="w-4 h-4" />
          ) : (
            <IconShield className="w-4 h-4" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-mono text-xs text-text-muted uppercase tracking-widest">
            {step.phase}
          </p>
          <p className="font-display font-semibold text-sm text-text">
            {step.label}
          </p>
        </div>
        {isActive && (
          <IconArrow className={`w-4 h-4 flex-shrink-0 ${iconColor}`} />
        )}
      </div>
    </button>
  );
}

export default function SecurityDemo() {
  const [activeStep, setActiveStep] = useState(ATTACK_STEPS[0].id);
  const [showStack, setShowStack] = useState(false);

  const step = ATTACK_STEPS.find((s) => s.id === activeStep);

  const outcomeColor =
    step.outcome === "system"
      ? "border-success/30 bg-success/5 text-success"
      : "border-ember/30 bg-ember/5 text-ember";

  return (
    <div className="rc-page">
      <div className="max-w-6xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="mb-10"
        >
          <div className="flex items-center gap-2 mb-2">
            <IconWarning className="w-4 h-4 text-ember" />
            <span className="font-mono text-xs text-ember uppercase tracking-widest">
              Attack Simulation
            </span>
          </div>
          <h1 className="font-display text-5xl font-black text-text">
            SECURITY DEMO
          </h1>
          <p className="font-body text-text-muted mt-3 max-w-xl">
            Step through a live Sybil attack against the DAO governance layer.
            See exactly which system checkpoint detects or blocks each move.
          </p>
        </motion.div>

        <div className="grid lg:grid-cols-[280px_1fr] gap-6">
          <ScrollReveal className="space-y-2" direction="left" amount={0.12}>
            {ATTACK_STEPS.map((s) => (
              <StepCard
                key={s.id}
                step={s}
                isActive={s.id === activeStep}
                onClick={() => setActiveStep(s.id)}
              />
            ))}
            <button
              onClick={() => setShowStack(!showStack)}
              className={[
                "w-full text-left rounded-xl border p-4 transition-all duration-200 mt-4",
                showStack
                  ? "border-cyan/40 bg-cyan/5"
                  : "border-border bg-raised hover:border-cyan/20",
              ].join(" ")}
            >
              <div className="flex items-center gap-3">
                <IconShield className="w-4 h-4 text-cyan" />
                <div>
                  <p className="font-mono text-xs text-text-muted uppercase tracking-widest">
                    Full Stack
                  </p>
                  <p className="font-display font-semibold text-sm text-text">
                    Defense Architecture
                  </p>
                </div>
              </div>
            </button>
          </ScrollReveal>

          <ScrollReveal direction="right" delay={0.05} amount={0.12}>
            <div>
              <AnimatePresence mode="wait">
                {showStack ? (
                  <motion.div
                    key="stack"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    transition={{ duration: 0.25 }}
                  >
                    <Card className="p-6">
                      <div className="flex items-center gap-3 mb-6">
                        <IconShield className="w-5 h-5 text-cyan" />
                        <h2 className="font-display text-xl font-bold text-text">
                          Defense Architecture
                        </h2>
                      </div>
                      <p className="text-text-muted text-sm mb-6">
                        Eight independent defense layers protect fund
                        disbursement. An attacker must defeat all layers
                        simultaneously — the combination is what prevents
                        real-world exploitation.
                      </p>
                      <div className="space-y-3">
                        {DEFENSE_STACK.map((item, i) => {
                          const ringColor =
                            item.color === "cyan"
                              ? "bg-cyan/10 border-cyan/20 text-cyan"
                              : item.color === "success"
                              ? "bg-success/10 border-success/20 text-success"
                              : "bg-amber/10 border-amber/20 text-amber";
                          return (
                            <motion.div
                              key={item.layer}
                              initial={{ opacity: 0, x: 12 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: i * 0.04 }}
                              className="flex items-start gap-4 bg-surface border border-border rounded-xl px-4 py-3"
                            >
                              <div
                                className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 border font-mono text-xs font-bold mt-0.5 ${ringColor}`}
                              >
                                {i + 1}
                              </div>
                              <div>
                                <p className="font-mono text-sm font-semibold text-text mb-1">
                                  {item.layer}
                                </p>
                                <p className="text-text-muted text-xs font-body">
                                  {item.detail}
                                </p>
                              </div>
                            </motion.div>
                          );
                        })}
                      </div>
                    </Card>
                  </motion.div>
                ) : (
                  <motion.div
                    key={step.id}
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    transition={{ duration: 0.25 }}
                    className="space-y-4"
                  >
                    <Card className="p-5">
                      <div className="flex items-start justify-between gap-3 mb-3">
                        <div>
                          <p className="font-mono text-xs text-text-muted uppercase tracking-widest mb-1">
                            {step.phase}
                          </p>
                          <h2 className="font-display text-2xl font-bold text-text">
                            {step.label}
                          </h2>
                        </div>
                      </div>
                      <p className="text-text-muted text-sm font-body">
                        {step.description}
                      </p>
                    </Card>

                    {step.attacks.length > 0 && (
                      <Card className="overflow-hidden">
                        <div className="px-5 py-3 border-b border-border">
                          <p className="font-mono text-xs text-ember uppercase tracking-widest">
                            Attacker Actions
                          </p>
                        </div>
                        <div className="divide-y divide-border">
                          {step.attacks.map((a, i) => (
                            <div key={i} className="px-5 py-3">
                              <p className="text-sm text-text mb-1 font-body">
                                {a.action}
                              </p>
                              <code className="text-xs font-mono text-ember/80 bg-ember/5 px-2 py-1 rounded">
                                {a.code}
                              </code>
                            </div>
                          ))}
                        </div>
                      </Card>
                    )}

                    {step.defenses.length > 0 && (
                      <Card className="overflow-hidden">
                        <div className="px-5 py-3 border-b border-border">
                          <p className="font-mono text-xs text-cyan uppercase tracking-widest">
                            Defense Layer Response
                          </p>
                        </div>
                        <div className="p-4 space-y-3">
                          {step.defenses.map((d, i) => (
                            <DefenseRow key={i} defense={d} />
                          ))}
                        </div>
                      </Card>
                    )}

                    <div
                      className={`rounded-xl border px-5 py-4 ${outcomeColor}`}
                    >
                      <div className="flex items-start gap-3">
                        {step.outcome === "system" ? (
                          <IconCheck className="w-5 h-5 flex-shrink-0 mt-0.5" />
                        ) : (
                          <IconWarning className="w-5 h-5 flex-shrink-0 mt-0.5" />
                        )}
                        <div>
                          <p className="font-mono text-xs uppercase tracking-widest mb-1 opacity-70">
                            {step.outcome === "system"
                              ? "System Response"
                              : "Attacker Outcome"}
                          </p>
                          <p className="font-body text-sm">
                            {step.outcomeLabel}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-between">
                      {(() => {
                        const idx = ATTACK_STEPS.findIndex(
                          (s) => s.id === activeStep,
                        );
                        return (
                          <>
                            <button
                              disabled={idx === 0}
                              onClick={() =>
                                setActiveStep(ATTACK_STEPS[idx - 1].id)
                              }
                              className="font-mono text-xs text-text-muted hover:text-text transition-colors disabled:opacity-30"
                            >
                              Previous phase
                            </button>
                            <button
                              disabled={idx === ATTACK_STEPS.length - 1}
                              onClick={() =>
                                setActiveStep(ATTACK_STEPS[idx + 1].id)
                              }
                              className="font-mono text-xs text-amber hover:text-amber/80 transition-colors disabled:opacity-30"
                            >
                              Next phase
                            </button>
                          </>
                        );
                      })()}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </ScrollReveal>
        </div>

        {/* Threat summary bar */}
        <ScrollReveal delay={0.1} amount={0.12}>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            className="mt-10 rounded-xl border border-border bg-raised px-6 py-5"
          >
            <p className="font-mono text-xs text-text-muted uppercase tracking-widest mb-4">
              Attack Scenario Summary
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: "Sybil Wallets", value: "15", color: "text-ember" },
                {
                  label: "Votes Needed (Quorum)",
                  value: "14 of 135",
                  color: "text-amber",
                },
                {
                  label: "MATIC at Risk",
                  value: "40,000",
                  color: "text-ember",
                },
                { label: "Defense Layers", value: "8", color: "text-success" },
              ].map((item) => (
                <div key={item.label} className="text-center">
                  <p
                    className={`font-display text-3xl font-black ${item.color}`}
                  >
                    {item.value}
                  </p>
                  <p className="font-mono text-xs text-text-muted mt-1">
                    {item.label}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>
        </ScrollReveal>
      </div>
    </div>
  );
}
