/**
 * DAOVoting.jsx — Proposal list and voting interface.
 *
 * Features:
 *  - List proposals from the backend with on-chain state enrichment
 *  - Proposal detail drawer with vote counts / breakdown
 *  - Cast vote (For / Against / Abstain) with reason
 *  - Real-time proposal state from contract
 */

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { proposals as proposalsApi } from "../lib/api";
import {
  useCastVote,
  useProposalOnChain,
  useHasVoted,
  useQueueProposal,
  useExecuteProposal,
} from "../hooks/useProposals";
import { useWallet } from "../context/WalletContext";
import { useAuth } from "../context/AuthContext";
import { PROPOSAL_STATES, VOTE_SUPPORT } from "../lib/contracts";
import { shortHash, formatDate, formatDatetime } from "../lib/formatters";
import Button from "../components/common/Button";
import Card from "../components/common/Card";
import Badge from "../components/common/Badge";
import ScrollReveal from "../components/common/ScrollReveal";
import TxStatus from "../components/common/TxStatus";
import Spinner from "../components/common/Spinner";
import EmptyState from "../components/common/EmptyState";
import ProofVerificationCard from "../components/proof/ProofVerificationCard";

function IconVote({ className = "w-5 h-5" }) {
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
        d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
      />
    </svg>
  );
}
function IconChevron({ className = "w-4 h-4", direction = "right" }) {
  return (
    <svg
      className={[className, direction === "down" ? "rotate-90" : ""].join(" ")}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      viewBox="0 0 24 24"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 18l6-6-6-6" />
    </svg>
  );
}

function VoteBar({ forVotes, againstVotes, abstainVotes }) {
  const total =
    BigInt(forVotes ?? 0) +
    BigInt(againstVotes ?? 0) +
    BigInt(abstainVotes ?? 0);
  if (total === 0n) {
    return (
      <div className="vote-bar">
        <div className="flex-1 bg-border rounded-sm" />
      </div>
    );
  }
  const forPct = Number((BigInt(forVotes ?? 0) * 100n) / total);
  const againstPct = Number((BigInt(againstVotes ?? 0) * 100n) / total);
  const abstainPct = 100 - forPct - againstPct;

  return (
    <div className="vote-bar">
      {forPct > 0 && (
        <div
          className="bg-success rounded-sm transition-all"
          style={{ width: `${forPct}%`, height: "100%" }}
          title={`For: ${forPct}%`}
        />
      )}
      {againstPct > 0 && (
        <div
          className="bg-ember rounded-sm transition-all"
          style={{ width: `${againstPct}%`, height: "100%" }}
          title={`Against: ${againstPct}%`}
        />
      )}
      {abstainPct > 0 && (
        <div
          className="bg-text-muted/40 rounded-sm transition-all"
          style={{ width: `${abstainPct}%`, height: "100%" }}
          title={`Abstain: ${abstainPct}%`}
        />
      )}
    </div>
  );
}

function ProposalRow({ proposal, onSelect, active }) {
  const stateInfo =
    PROPOSAL_STATES[proposal.onChainState ?? 0] ?? PROPOSAL_STATES[0];
  return (
    <motion.button
      type="button"
      onClick={() => onSelect(proposal)}
      whileTap={{ scale: 0.995 }}
      className={[
        "w-full text-left px-5 py-4 border-b border-border last:border-b-0 transition-all",
        active ? "bg-amber/5" : "hover:bg-raised/60",
      ].join(" ")}
    >
      <div className="flex items-start gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="font-mono text-xs text-text-muted">
              #{shortHash(String(proposal.proposalId ?? proposal.id ?? ""), 6)}
            </span>
            <span
              className={[
                "text-xs font-mono px-2 py-0.5 rounded-full border",
                stateInfo.bg,
                stateInfo.color,
                "border-current/30",
              ].join(" ")}
            >
              {stateInfo.label}
            </span>
          </div>
          <p className="text-text text-sm font-body leading-snug line-clamp-2">
            {proposal.description ?? `Proposal ${proposal.id}`}
          </p>
          <p className="text-text-muted text-xs font-mono mt-1.5">
            Campaign #{proposal.campaignId} · {formatDate(proposal.createdAt)}
          </p>
        </div>
        <div className="flex-shrink-0 text-right space-y-1.5">
          <p className="font-mono text-xs text-success">
            {Number(proposal.forVotes ?? 0).toLocaleString()} For
          </p>
          <p className="font-mono text-xs text-ember">
            {Number(proposal.againstVotes ?? 0).toLocaleString()} Against
          </p>
          <IconChevron className="w-4 h-4 text-text-muted ml-auto" />
        </div>
      </div>
      <div className="mt-3">
        <VoteBar
          forVotes={proposal.forVotes}
          againstVotes={proposal.againstVotes}
          abstainVotes={proposal.abstainVotes}
        />
      </div>
    </motion.button>
  );
}

function VotePanel({ proposal, onClose }) {
  const { address } = useWallet();
  const { isAuthenticated, signIn, signing } = useAuth();
  const { castVote, status, txHash, error, reset } = useCastVote();
  const {
    queue,
    status: queueStatus,
    txHash: queueTx,
    error: queueError,
    reset: queueReset,
  } = useQueueProposal();
  const {
    execute,
    status: execStatus,
    txHash: execTx,
    error: execError,
    reset: execReset,
  } = useExecuteProposal();
  const { fetchState } = useProposalOnChain(
    proposal?.proposalId ?? proposal?.id,
  );
  const { check: checkHasVoted } = useHasVoted(
    proposal?.proposalId ?? proposal?.id,
    address,
  );

  const [reason, setReason] = useState("");
  const [onChainData, setOnChainData] = useState(null);
  const [hasVoted, setHasVoted] = useState(false);
  const [loadingOnChain, setLoadingOnChain] = useState(false);

  const stateInfo =
    PROPOSAL_STATES[onChainData?.state ?? proposal?.onChainState ?? 0] ??
    PROPOSAL_STATES[0];

  const loadOnChain = useCallback(async () => {
    setLoadingOnChain(true);
    try {
      const [data, voted] = await Promise.all([fetchState(), checkHasVoted()]);
      if (data) setOnChainData(data);
      setHasVoted(Boolean(voted));
    } finally {
      setLoadingOnChain(false);
    }
  }, [fetchState, checkHasVoted]);

  useEffect(() => {
    if (proposal) loadOnChain();
  }, [proposal?.id, address]);

  const forVotes = onChainData?.forVotes ?? proposal?.forVotes ?? 0;
  const againstVotes = onChainData?.againstVotes ?? proposal?.againstVotes ?? 0;
  const abstainVotes = onChainData?.abstainVotes ?? proposal?.abstainVotes ?? 0;
  const total = BigInt(forVotes) + BigInt(againstVotes) + BigInt(abstainVotes);
  const forPct = total > 0n ? Number((BigInt(forVotes) * 100n) / total) : 0;
  const againstPct =
    total > 0n ? Number((BigInt(againstVotes) * 100n) / total) : 0;

  const isActive = (onChainData?.state ?? proposal?.onChainState) === 1;
  const canVote = isActive && isAuthenticated && !hasVoted && address;

  const handleVote = async (support) => {
    const rec = await castVote(
      proposal.proposalId ?? proposal.id,
      support,
      reason,
    );
    if (rec) {
      setHasVoted(true);
      await loadOnChain();
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-5 py-4 border-b border-border flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className="font-mono text-xs text-text-muted mb-1">
            #{shortHash(String(proposal?.proposalId ?? proposal?.id ?? ""), 8)}
          </p>
          <h2 className="font-display text-xl font-bold text-text leading-tight line-clamp-3">
            {proposal?.description ?? `Proposal #${proposal?.id}`}
          </h2>
        </div>
        <button
          onClick={onClose}
          className="text-text-muted hover:text-text flex-shrink-0 p-1"
        >
          <svg
            className="w-5 h-5"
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
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        <div className="flex items-center justify-between">
          <span
            className={[
              "text-sm font-mono px-3 py-1 rounded-full border",
              stateInfo.bg,
              stateInfo.color,
              "border-current/30",
            ].join(" ")}
          >
            {stateInfo.label}
          </span>
          {loadingOnChain && <Spinner size="sm" color="amber" />}
        </div>

        <div>
          <div className="space-y-2 mb-3">
            {[
              {
                label: "For",
                votes: forVotes,
                pct: forPct,
                color: "bg-success",
                textColor: "text-success",
              },
              {
                label: "Against",
                votes: againstVotes,
                pct: againstPct,
                color: "bg-ember",
                textColor: "text-ember",
              },
              {
                label: "Abstain",
                votes: abstainVotes,
                pct: total > 0n ? 100 - forPct - againstPct : 0,
                color: "bg-text-muted/40",
                textColor: "text-text-muted",
              },
            ].map(({ label, votes, pct: p, color, textColor }) => (
              <div key={label} className="flex items-center gap-3">
                <span className={`text-xs font-mono w-14 ${textColor}`}>
                  {label}
                </span>
                <div className="flex-1 h-1.5 bg-raised rounded-full overflow-hidden">
                  <motion.div
                    className={`h-full rounded-full ${color}`}
                    initial={{ width: 0 }}
                    animate={{ width: `${p}%` }}
                    transition={{ duration: 0.6, ease: "easeOut" }}
                  />
                </div>
                <span className="font-mono text-xs text-text-dim w-12 text-right">
                  {Number(votes ?? 0).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
          <p className="font-mono text-xs text-text-muted text-right">
            {Number(total).toLocaleString()} total votes
          </p>
        </div>

        <div className="space-y-2 text-sm font-mono">
          {[
            { label: "Campaign", value: `#${proposal?.campaignId ?? "—"}` },
            {
              label: "Proposer",
              value: shortHash(proposal?.proposer ?? "", 8),
            },
            { label: "Created", value: formatDatetime(proposal?.createdAt) },
          ].map(({ label, value }) => (
            <div
              key={label}
              className="flex justify-between py-2 border-b border-border"
            >
              <span className="text-text-muted">{label}</span>
              <span className="text-text">{value}</span>
            </div>
          ))}
        </div>

        <ProofVerificationCard
          proposalId={proposal?.proposalId ?? proposal?.id ?? null}
        />

        {hasVoted ? (
          <div className="bg-success/5 border border-success/20 rounded-xl p-4 text-center">
            <p className="text-success font-semibold text-sm">
              You have already voted on this proposal.
            </p>
          </div>
        ) : !isAuthenticated ? (
          <div className="bg-amber/5 border border-amber/20 rounded-xl p-4 text-center">
            <p className="text-amber text-sm mb-3">
              Sign in with Ethereum to vote.
            </p>
            <Button
              variant="amber"
              size="sm"
              onClick={signIn}
              loading={signing}
            >
              Sign In
            </Button>
          </div>
        ) : canVote ? (
          <div className="space-y-3">
            <label className="block text-xs font-mono text-text-muted uppercase tracking-widest">
              Reason (optional)
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="State your reasoning…"
              rows={3}
              className="w-full bg-raised border border-border rounded-lg px-3 py-2 text-text text-sm placeholder:text-text-muted focus:border-amber/50 focus:outline-none resize-none font-body"
            />
            <div className="grid grid-cols-3 gap-2">
              <Button
                variant="cyan"
                size="sm"
                loading={status === "pending" || status === "mining"}
                onClick={() => handleVote(VOTE_SUPPORT.For)}
                className="flex-col gap-0.5 h-14"
              >
                <span className="text-lg">&#9650;</span>
                <span className="text-xs">For</span>
              </Button>
              <Button
                variant="danger"
                size="sm"
                loading={status === "pending" || status === "mining"}
                onClick={() => handleVote(VOTE_SUPPORT.Against)}
                className="flex-col gap-0.5 h-14"
              >
                <span className="text-lg">&#9660;</span>
                <span className="text-xs">Against</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                loading={status === "pending" || status === "mining"}
                onClick={() => handleVote(VOTE_SUPPORT.Abstain)}
                className="flex-col gap-0.5 h-14"
              >
                <span className="text-lg">&#8212;</span>
                <span className="text-xs">Abstain</span>
              </Button>
            </div>
            <TxStatus status={status} txHash={txHash} error={error} />
          </div>
        ) : !isActive ? (
          <div className="bg-raised border border-border rounded-xl p-4 text-center">
            <p className="text-text-muted text-sm">
              Voting is not active for this proposal.
            </p>
          </div>
        ) : null}

        {/* Queue: proposal succeeded, waiting to be queued in Timelock */}
        {(onChainData?.state ?? proposal?.onChainState) === 4 && (
          <div className="space-y-3">
            <div className="bg-success/5 border border-success/20 rounded-xl p-4 text-center">
              <p className="text-success font-semibold text-sm mb-3">
                Proposal passed! Queue it in the Timelock to proceed.
              </p>
              <Button
                variant="cyan"
                className="w-full"
                loading={queueStatus === "pending" || queueStatus === "mining"}
                onClick={() => queue(proposal)}
              >
                Queue Proposal
              </Button>
            </div>
            <TxStatus
              status={queueStatus}
              txHash={queueTx}
              error={queueError}
            />
          </div>
        )}

        {/* Execute: proposal is queued and Timelock delay has passed */}
        {(onChainData?.state ?? proposal?.onChainState) === 5 && (
          <div className="space-y-3">
            <div className="bg-violet/5 border border-violet/20 rounded-xl p-4 text-center">
              <p className="text-violet font-semibold text-sm mb-3">
                Queued in Timelock. Execute to release funds.
              </p>
              <Button
                variant="amber"
                className="w-full"
                loading={execStatus === "pending" || execStatus === "mining"}
                onClick={() => execute(proposal)}
              >
                Execute and Release Funds
              </Button>
            </div>
            <TxStatus status={execStatus} txHash={execTx} error={execError} />
          </div>
        )}
      </div>
    </div>
  );
}

export default function DAOVoting() {
  const [selectedProposal, setSelectedProposal] = useState(null);
  const [filter, setFilter] = useState("all");

  const { data, isLoading } = useQuery({
    queryKey: ["proposals", filter],
    queryFn: () => proposalsApi.list({ page: 1, pageSize: 20 }),
    staleTime: 15_000,
    refetchInterval: 30_000,
  });

  const allProposals = data?.data?.proposals ?? data?.data ?? [];
  const filtered =
    filter === "all"
      ? allProposals
      : allProposals.filter((p) => {
          const s = p.onChainState ?? 0;
          if (filter === "active") return s === 1;
          if (filter === "succeeded") return s === 4 || s === 7;
          if (filter === "defeated") return s === 3 || s === 2;
          return true;
        });

  const FILTERS = [
    { id: "all", label: "All" },
    { id: "active", label: "Active" },
    { id: "succeeded", label: "Passed" },
    { id: "defeated", label: "Defeated" },
  ];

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
            <IconVote className="w-4 h-4 text-violet" />
            <span className="font-mono text-xs text-violet uppercase tracking-widest">
              DAO Governance
            </span>
          </div>
          <h1 className="font-display text-5xl font-black text-text">
            PROPOSAL VOTING
          </h1>
          <p className="text-text-muted mt-2">
            SSI-verified members vote on fund release proposals. 10% quorum
            required. 3-day voting period. Timelock-delayed execution.
          </p>
        </motion.div>

        <div className="grid lg:grid-cols-[1fr_400px] gap-6 items-start">
          <ScrollReveal className="space-y-4" direction="left" amount={0.12}>
            <div className="flex gap-1 bg-deep border border-border rounded-xl p-1 w-fit">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFilter(f.id)}
                  className={[
                    "px-4 py-1.5 rounded-lg text-sm font-body transition-all relative",
                    filter === f.id
                      ? "text-text"
                      : "text-text-muted hover:text-text-dim",
                  ].join(" ")}
                >
                  {filter === f.id && (
                    <motion.span
                      layoutId="filter-bg"
                      className="absolute inset-0 bg-surface border border-border rounded-lg"
                    />
                  )}
                  <span className="relative z-10">{f.label}</span>
                </button>
              ))}
            </div>

            <Card className="overflow-hidden">
              {isLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Spinner size="lg" />
                </div>
              ) : filtered.length === 0 ? (
                <EmptyState
                  title="No proposals found"
                  description="Governance proposals will appear here once submitted."
                />
              ) : (
                <div>
                  {filtered.map((p) => (
                    <ProposalRow
                      key={p.proposalId ?? p.id}
                      proposal={p}
                      onSelect={setSelectedProposal}
                      active={selectedProposal?.id === p.id}
                    />
                  ))}
                </div>
              )}
            </Card>
          </ScrollReveal>

          <ScrollReveal
            className="sticky top-20"
            direction="right"
            delay={0.06}
            amount={0.12}
          >
            <AnimatePresence mode="wait">
              {selectedProposal ? (
                <motion.div
                  key={selectedProposal.id}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  transition={{ duration: 0.25 }}
                >
                  <Card
                    className="max-h-[calc(100dvh-6rem)] overflow-hidden flex flex-col"
                    glow="cyan"
                  >
                    <VotePanel
                      proposal={selectedProposal}
                      onClose={() => setSelectedProposal(null)}
                    />
                  </Card>
                </motion.div>
              ) : (
                <motion.div
                  key="placeholder"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  <Card className="p-10 text-center border-dashed">
                    <IconVote className="w-10 h-10 text-text-muted mx-auto mb-4" />
                    <p className="text-text-muted text-sm">
                      Select a proposal to view details and cast your vote.
                    </p>
                  </Card>
                </motion.div>
              )}
            </AnimatePresence>
          </ScrollReveal>
        </div>
      </div>
    </div>
  );
}
