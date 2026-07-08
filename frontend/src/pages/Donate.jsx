/**
 * Donate.jsx — Campaign browser + native MATIC donation form.
 *
 * Flow:
 *  1. Browse / search active campaigns
 *  2. Select campaign
 *  3. Enter amount, toggle anonymous
 *  4. Confirm MetaMask tx
 *  5. Show TxStatus panel
 */

import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { campaigns as campaignsApi } from "../lib/api";
import { useDonation } from "../hooks/useDonation";
import { useWallet } from "../context/WalletContext";
import { formatMatic, formatDate } from "../lib/formatters";
import Button from "../components/common/Button";
import Card from "../components/common/Card";
import TxStatus from "../components/common/TxStatus";
import Spinner from "../components/common/Spinner";
import EmptyState from "../components/common/EmptyState";
import ScrollReveal from "../components/common/ScrollReveal";

function IconSearch({ className = "w-4 h-4" }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      viewBox="0 0 24 24"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m16.5 16.5 3.5 3.5" strokeLinecap="round" />
    </svg>
  );
}
function IconFire({ className = "w-4 h-4" }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24">
      <path d="M12 23C8.13 23 5 19.87 5 16c0-3.18 2.13-5.87 5.06-6.72A6.003 6.003 0 0 0 12 14a6.002 6.002 0 0 0 5.95-5.32C19.83 10.33 22 13.33 22 16c0 3.87-3.13 7-7 7z" />
    </svg>
  );
}

const PRESET_AMOUNTS = ["10", "50", "100", "500"];

function CampaignOption({ campaign, selected, onSelect }) {
  const raised = Number(campaign.totalRaised ?? 0);
  return (
    <motion.button
      type="button"
      onClick={() => onSelect(campaign)}
      whileTap={{ scale: 0.98 }}
      className={[
        "w-full text-left p-4 rounded-xl border transition-all focus-ring",
        selected
          ? "border-amber/40 bg-amber/5"
          : "border-border bg-surface hover:border-border-bright",
      ].join(" ")}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="font-mono text-xs text-amber uppercase tracking-widest">
              #{campaign.id}
            </span>
            {campaign.active && (
              <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse-slow" />
            )}
          </div>
          <p className="font-display font-semibold text-base text-text leading-tight truncate">
            {campaign.disasterTag ?? campaign.tag ?? `Campaign ${campaign.id}`}
          </p>
          <p className="text-text-muted text-xs mt-1 font-mono">
            {formatMatic(raised)} MATIC raised
          </p>
        </div>
        <div
          className={[
            "w-5 h-5 rounded-full border-2 flex-shrink-0 mt-1 transition-all",
            selected ? "border-amber bg-amber" : "border-border",
          ].join(" ")}
        />
      </div>
      <div className="mt-3 progress-track">
        <div
          className="progress-fill-amber"
          style={{ width: `${Math.min(100, (raised / 5e21) * 100)}%` }}
        />
      </div>
    </motion.button>
  );
}

export default function Donate() {
  const { address, connect, isPolygon, targetChainName, switchToPolygon } =
    useWallet();
  const [searchParams] = useSearchParams();
  const preselectedId = searchParams.get("campaign");

  const [selectedCampaign, setSelectedCampaign] = useState(null);
  const [amount, setAmount] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [search, setSearch] = useState("");

  const queryClient = useQueryClient();
  const { donate, status, txHash, error, validationError, reset } =
    useDonation();

  const { data, isLoading } = useQuery({
    queryKey: ["campaigns", "active"],
    queryFn: () => campaignsApi.list({ page: 1, pageSize: 20 }),
    staleTime: 10_000,
    refetchInterval: 15_000,
  });
  const allCampaigns = data?.data?.campaigns ?? data?.data ?? [];
  const activeCampaigns = allCampaigns.filter((c) => c.active !== false);

  const filtered = activeCampaigns.filter((c) =>
    (c.disasterTag ?? c.tag ?? "").toLowerCase().includes(search.toLowerCase()),
  );

  useEffect(() => {
    if (preselectedId && activeCampaigns.length) {
      const found = activeCampaigns.find((c) => String(c.id) === preselectedId);
      if (found) setSelectedCampaign(found);
    }
  }, [preselectedId, activeCampaigns.length]);

  const handleDonate = async (e) => {
    e.preventDefault();
    const rec = await donate({
      campaignId: selectedCampaign.id,
      amountEth: amount,
      isAnonymous,
    });
    if (rec) {
      setAmount("");
      // Invalidate campaign queries so the list and selected campaign
      // show updated totalRaised immediately after the donation mines.
      queryClient.invalidateQueries({ queryKey: ["campaigns"] });
      // Also fetch the single campaign to update the displayed amount.
      campaignsApi
        .get(selectedCampaign.id)
        .then((res) => {
          const fresh = res?.data;
          if (fresh) setSelectedCampaign((prev) => ({ ...prev, ...fresh }));
        })
        .catch(() => {});
    }
  };

  const isSuccess = status === "success";
  const isBusy = status === "pending" || status === "mining";

  return (
    <div className="rc-page">
      <div className="max-w-5xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="mb-10"
        >
          <div className="flex items-center gap-2 mb-2">
            <IconFire className="w-5 h-5 text-amber" />
            <span className="font-mono text-xs text-amber uppercase tracking-widest">
              Donate
            </span>
          </div>
          <h1 className="font-display text-5xl font-black text-text">
            FUND A CAMPAIGN
          </h1>
          <p className="text-text-muted mt-2 text-base">
            Select a campaign, set your amount. Your MATIC goes into escrow and
            is released only after DAO approval and IPFS proof verification.
          </p>
        </motion.div>

        <div className="grid lg:grid-cols-[1fr_400px] gap-8 items-start">
          <ScrollReveal className="space-y-4" direction="left" amount={0.12}>
            <div className="relative">
              <IconSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input
                type="text"
                placeholder="Search campaigns…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-surface border border-border rounded-xl pl-9 pr-4 py-3 text-text placeholder:text-text-muted focus:border-amber/60 focus:outline-none font-body text-sm transition-colors"
              />
            </div>

            {isLoading ? (
              <div className="flex items-center justify-center py-16">
                <Spinner size="lg" />
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState
                title="No active campaigns"
                description="Check back later for new crisis relief campaigns."
              />
            ) : (
              <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                {filtered.map((c) => (
                  <CampaignOption
                    key={c.id}
                    campaign={c}
                    selected={selectedCampaign?.id === c.id}
                    onSelect={(cam) => {
                      setSelectedCampaign(cam);
                      reset();
                    }}
                  />
                ))}
              </div>
            )}
          </ScrollReveal>

          <ScrollReveal direction="right" delay={0.05} amount={0.12}>
            <AnimatePresence mode="wait">
              {selectedCampaign ? (
                <motion.div
                  key="form"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  transition={{ duration: 0.3 }}
                >
                  <Card className="p-6" glow="amber">
                    <div className="mb-6 pb-5 border-b border-border">
                      <p className="text-xs font-mono text-amber uppercase tracking-widest mb-1">
                        Selected Campaign
                      </p>
                      <h2 className="font-display text-2xl font-bold text-text">
                        {selectedCampaign.disasterTag ??
                          `Campaign #${selectedCampaign.id}`}
                      </h2>
                      <div className="flex items-center gap-4 mt-2 text-sm text-text-muted font-mono">
                        <span>ID: #{selectedCampaign.id}</span>
                        <span>{formatDate(selectedCampaign.createdAt)}</span>
                      </div>
                      <div className="mt-3">
                        <div className="flex justify-between text-sm mb-1">
                          <span className="text-text-muted">Total raised</span>
                          <span className="text-amber font-mono">
                            {formatMatic(selectedCampaign.totalRaised)} MATIC
                          </span>
                        </div>
                        <div className="progress-track">
                          <div
                            className="progress-fill-amber"
                            style={{
                              width: `${Math.min(
                                100,
                                (Number(selectedCampaign.totalRaised ?? 0) /
                                  5e21) *
                                  100,
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {isSuccess ? (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="text-center py-6"
                      >
                        <div className="w-14 h-14 rounded-full bg-success/10 border border-success/30 flex items-center justify-center mx-auto mb-4">
                          <svg
                            className="w-7 h-7 text-success"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2}
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M5 13l4 4L19 7"
                            />
                          </svg>
                        </div>
                        <h3 className="font-display text-2xl font-bold text-success mb-2">
                          DONATION CONFIRMED
                        </h3>
                        <p className="text-text-muted text-sm mb-6">
                          Your funds are now in escrow and will be released once
                          the DAO approves a matching proof.
                        </p>
                        <TxStatus status={status} txHash={txHash} />
                        <Button
                          variant="outline"
                          className="mt-5 w-full"
                          onClick={() => {
                            reset();
                            setAmount("");
                          }}
                        >
                          Donate Again
                        </Button>
                      </motion.div>
                    ) : (
                      <form onSubmit={handleDonate} className="space-y-5">
                        <div>
                          <label className="block text-sm text-text-muted mb-2">
                            Quick amounts (MATIC)
                          </label>
                          <div className="grid grid-cols-4 gap-2">
                            {PRESET_AMOUNTS.map((p) => (
                              <button
                                key={p}
                                type="button"
                                onClick={() => setAmount(p)}
                                className={[
                                  "py-2 text-sm font-mono rounded-lg border transition-all",
                                  amount === p
                                    ? "border-amber bg-amber/10 text-amber"
                                    : "border-border bg-raised text-text-dim hover:border-border-bright",
                                ].join(" ")}
                              >
                                {p}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="block text-sm text-text-muted mb-1.5">
                            Custom amount (MATIC)
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              placeholder="0.00"
                              value={amount}
                              onChange={(e) => setAmount(e.target.value)}
                              className="w-full bg-raised border border-border rounded-xl px-4 py-3 pr-16 text-text font-mono text-lg placeholder:text-text-muted focus:border-amber/60 focus:outline-none transition-colors"
                            />
                            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-text-muted font-mono text-sm">
                              MATIC
                            </span>
                          </div>
                          {(validationError || error) && (
                            <p className="text-ember text-xs mt-1.5 font-mono">
                              {validationError ?? error}
                            </p>
                          )}
                        </div>

                        <label className="flex items-center gap-3 cursor-pointer group">
                          <div
                            className={[
                              "relative w-10 h-5 rounded-full border transition-all",
                              isAnonymous
                                ? "bg-amber border-amber"
                                : "bg-raised border-border",
                            ].join(" ")}
                            onClick={() => setIsAnonymous((v) => !v)}
                            role="checkbox"
                            aria-checked={isAnonymous}
                            tabIndex={0}
                            onKeyDown={(e) =>
                              e.key === " " && setIsAnonymous((v) => !v)
                            }
                          >
                            <div
                              className={[
                                "absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all shadow",
                                isAnonymous ? "left-5" : "left-0.5",
                              ].join(" ")}
                            />
                          </div>
                          <span className="text-sm text-text-dim group-hover:text-text transition-colors">
                            Anonymous donation
                          </span>
                        </label>

                        {!address ? (
                          <Button
                            variant="amber"
                            className="w-full"
                            onClick={connect}
                          >
                            Connect Wallet to Donate
                          </Button>
                        ) : !isPolygon ? (
                          <Button
                            variant="danger"
                            className="w-full"
                            onClick={switchToPolygon}
                          >
                            Switch to {targetChainName}
                          </Button>
                        ) : (
                          <Button
                            type="submit"
                            variant="amber"
                            className="w-full font-display text-lg tracking-wide"
                            loading={isBusy}
                            disabled={!amount || isBusy}
                          >
                            {isBusy
                              ? "Processing…"
                              : `Donate ${amount || "0"} MATIC`}
                          </Button>
                        )}

                        <TxStatus
                          status={status}
                          txHash={txHash}
                          error={error}
                        />

                        <p className="text-xs text-text-muted text-center leading-relaxed">
                          Funds are held in smart-contract escrow and released
                          only via DAO governance vote with matching IPFS proof.
                        </p>
                      </form>
                    )}
                  </Card>
                </motion.div>
              ) : (
                <motion.div
                  key="placeholder"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  <Card className="p-8 text-center border-dashed">
                    <div className="text-amber/40 mb-4">
                      <svg
                        className="w-12 h-12 mx-auto"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1}
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M15 10l-5 5m0-5l5 5M12 3v1m0 16v1M3 12h1m16 0h1"
                        />
                        <circle cx="12" cy="12" r="9" />
                      </svg>
                    </div>
                    <p className="text-text-muted font-body">
                      Select a campaign on the left to begin your donation.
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
