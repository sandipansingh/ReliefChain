/**
 * FundTracker.jsx — Real-time fund flow dashboard.
 *
 * Features:
 *  - Live donation stats
 *  - Fund flow timeline chart
 *  - Campaign progress bars
 *  - Live donation feed
 *  - TX lookup by hash
 */

import { useState } from "react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import {
  donations as donationsApi,
  campaigns as campaignsApi,
  releases as releasesApi,
  proofs as proofsApi,
} from "../lib/api";
import DisasterMap from "../components/map/DisasterMap";
import {
  formatMatic,
  formatCount,
  formatDatetime,
  shortHash,
  shortAddress,
  txExplorerUrl,
} from "../lib/formatters";
import Card from "../components/common/Card";
import StatCard from "../components/common/StatCard";
import Badge from "../components/common/Badge";
import Spinner from "../components/common/Spinner";
import ScrollReveal from "../components/common/ScrollReveal";
import FundFlowChart from "../components/charts/FundFlowChart";
import CampaignProgress from "../components/charts/CampaignProgress";
import DonationTimeline from "../components/charts/DonationTimeline";

function IconActivity({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      viewBox="0 0 24 24"
    >
      <polyline
        points="22 12 18 12 15 21 9 3 6 12 2 12"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
function IconCoin({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      viewBox="0 0 24 24"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v1m0 8v1M9 12h6" strokeLinecap="round" />
    </svg>
  );
}
function IconUsers({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      viewBox="0 0 24 24"
    >
      <circle cx="9" cy="7" r="3" />
      <path d="M3 20a6 6 0 0112 0" strokeLinecap="round" />
      <circle cx="17" cy="7" r="3" />
      <path d="M21 20a6 6 0 00-6-5.5" strokeLinecap="round" />
    </svg>
  );
}
function IconArrow({ className = "w-5 h-5" }) {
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
        d="M5 12h14m-7-7l7 7-7 7"
      />
    </svg>
  );
}

function DonationRow({ donation, index }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, delay: index * 0.04 }}
      className="flex items-center gap-4 px-5 py-3.5 border-b border-border last:border-b-0 hover:bg-raised/40 transition-colors"
    >
      <div className="w-8 h-8 rounded-lg bg-amber/10 border border-amber/20 flex items-center justify-center flex-shrink-0">
        <IconCoin className="w-4 h-4 text-amber" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-mono text-amber font-semibold text-sm">
            {formatMatic(donation.amount)} MATIC
          </span>
          <span className="text-text-muted text-xs font-mono">
            Campaign #{donation.campaignId}
          </span>
        </div>
        <div className="flex items-center gap-2 mt-0.5">
          {donation.donor ? (
            <span className="font-mono text-xs text-text-dim">
              {shortAddress(donation.donor)}
            </span>
          ) : (
            <span className="font-mono text-xs text-text-muted italic">
              anonymous
            </span>
          )}
          <span className="text-text-muted text-xs">
            {formatDatetime(donation.createdAt ?? donation.timestamp)}
          </span>
        </div>
      </div>
      <a
        href={txExplorerUrl(donation.txHash)}
        target="_blank"
        rel="noopener noreferrer"
        className="font-mono text-xs text-text-muted hover:text-cyan transition-colors flex-shrink-0"
        title={donation.txHash}
      >
        {shortHash(donation.txHash ?? "", 6)}
      </a>
    </motion.div>
  );
}

function TxLookup() {
  const [txHash, setTxHash] = useState("");
  const [submitted, setSubmitted] = useState("");

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["tx", submitted],
    queryFn: () => donationsApi.byTx(submitted),
    enabled: Boolean(submitted),
    retry: false,
  });

  const result = data?.data;

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <input
          type="text"
          placeholder="0x transaction hash…"
          value={txHash}
          onChange={(e) => setTxHash(e.target.value)}
          className="flex-1 bg-raised border border-border rounded-xl px-4 py-3 text-text font-mono text-sm placeholder:text-text-muted focus:border-amber/50 focus:outline-none transition-colors"
        />
        <button
          onClick={() => setSubmitted(txHash.trim())}
          disabled={!txHash.trim() || isLoading}
          className="px-5 py-3 bg-amber text-void font-semibold text-sm rounded-xl hover:bg-amber-dim transition-colors disabled:opacity-40 font-display"
        >
          {isLoading ? <Spinner size="sm" color="amber" /> : "Look Up"}
        </button>
      </div>

      {isError && (
        <div className="bg-ember/5 border border-ember/20 rounded-lg px-4 py-3 text-ember text-sm font-mono">
          {error?.message ?? "Transaction not found."}
        </div>
      )}

      {result && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-raised border border-border rounded-xl p-5 space-y-3 font-mono text-sm"
        >
          {Object.entries(result).map(([k, v]) => (
            <div
              key={k}
              className="flex justify-between gap-3 py-1.5 border-b border-border last:border-b-0"
            >
              <span className="text-text-muted capitalize">{k}</span>
              <span className="text-text text-right break-all max-w-[60%]">
                {String(v)}
              </span>
            </div>
          ))}
          <a
            href={txExplorerUrl(submitted)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-cyan hover:underline mt-2"
          >
            View on Polygonscan
            <IconArrow className="w-3.5 h-3.5" />
          </a>
        </motion.div>
      )}
    </div>
  );
}

export default function FundTracker() {
  const [activeSection, setActiveSection] = useState("overview");

  const { data: statsData, isLoading: loadingStats } = useQuery({
    queryKey: ["donation-stats"],
    queryFn: () => donationsApi.stats(),
    staleTime: 30_000,
    refetchInterval: 30_000,
  });

  const { data: donationsData, isLoading: loadingDonations } = useQuery({
    queryKey: ["donations-recent"],
    queryFn: () =>
      donationsApi.list({ page: 1, pageSize: 20, sortBy: "createdAt:desc" }),
    staleTime: 15_000,
    refetchInterval: 20_000,
  });

  const { data: campaignsData } = useQuery({
    queryKey: ["campaigns-all"],
    queryFn: () => campaignsApi.list({ page: 1, pageSize: 20 }),
    staleTime: 60_000,
  });

  const { data: releasesData } = useQuery({
    queryKey: ["releases"],
    queryFn: () => releasesApi.list({ page: 1, pageSize: 10 }),
    staleTime: 30_000,
  });

  const stats = statsData?.data ?? {};
  const recentDonations =
    donationsData?.data?.donations ?? donationsData?.data ?? [];
  const allCampaigns =
    campaignsData?.data?.campaigns ?? campaignsData?.data ?? [];
  const recentReleases =
    releasesData?.data?.releases ?? releasesData?.data ?? [];

  // Build chart data from campaigns
  const campaignChartData = allCampaigns.map((c) => ({
    tag: (c.disasterTag ?? c.tag ?? `#${c.id}`).slice(0, 10),
    totalRaised: Number(c.totalRaised ?? 0),
    totalDisbursed: Number(c.totalDisbursed ?? 0),
  }));

  const { data: mapData } = useQuery({
    queryKey: ["proofs-map"],
    queryFn: () => proofsApi.map(),
    staleTime: 60_000,
    retry: 1,
  });

  const SECTIONS = [
    { id: "overview", label: "Overview" },
    { id: "donations", label: "Donations" },
    { id: "releases", label: "Releases" },
    { id: "map", label: "Disaster Map" },
    { id: "lookup", label: "TX Lookup" },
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
            <span className="status-dot live" />
            <span className="font-mono text-xs text-success uppercase tracking-widest">
              Live Data
            </span>
            <span className="text-text-muted text-xs font-mono ml-1">
              · refreshes every 20s
            </span>
          </div>
          <h1 className="font-display text-5xl font-black text-text">
            FUND TRACKER
          </h1>
          <p className="text-text-muted mt-2">
            Real-time visibility into every donation, disbursement, and
            DAO-approved release.
          </p>
        </motion.div>

        <ScrollReveal
          className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8"
          delay={0.08}
        >
          <StatCard
            label="Total Raised"
            value={
              stats.totalRaisedMatic
                ? parseFloat(formatMatic(stats.totalRaisedMatic, 2))
                : 0
            }
            unit="MATIC"
            accent="amber"
            icon={IconCoin}
          />
          <StatCard
            label="Disbursed"
            value={
              stats.totalDisbursedMatic
                ? parseFloat(formatMatic(stats.totalDisbursedMatic, 2))
                : 0
            }
            unit="MATIC"
            accent="cyan"
            icon={IconArrow}
          />
          <StatCard
            label="Unique Donors"
            value={stats.uniqueDonors ?? 0}
            accent="success"
            icon={IconUsers}
          />
          <StatCard
            label="Transactions"
            value={stats.totalTransactions ?? 0}
            accent="ember"
            icon={IconActivity}
          />
        </ScrollReveal>

        <ScrollReveal className="w-fit mb-6" direction="left" amount={0.12}>
          <div className="flex gap-1 bg-deep border border-border rounded-xl p-1">
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                onClick={() => setActiveSection(s.id)}
                className={[
                  "px-4 py-1.5 rounded-lg text-sm font-body transition-all relative",
                  activeSection === s.id
                    ? "text-text"
                    : "text-text-muted hover:text-text-dim",
                ].join(" ")}
              >
                {activeSection === s.id && (
                  <motion.span
                    layoutId="track-tab"
                    className="absolute inset-0 bg-surface border border-border rounded-lg"
                  />
                )}
                <span className="relative z-10">{s.label}</span>
              </button>
            ))}
          </div>
        </ScrollReveal>

        {activeSection === "overview" && (
          <ScrollReveal amount={0.12}>
            <motion.div
              key="overview"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              <div className="grid lg:grid-cols-2 gap-6">
                <Card className="p-5">
                  <div className="flex justify-between items-center mb-4">
                    <h2 className="font-display text-lg font-semibold text-text">
                      Campaign Fund Flow
                    </h2>
                    <Badge variant="amber" dot>
                      MATIC
                    </Badge>
                  </div>
                  <CampaignProgress data={campaignChartData} />
                  <div className="flex gap-4 mt-3 text-xs font-mono text-text-muted">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-amber" />
                      Raised
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-cyan" />
                      Disbursed
                    </span>
                  </div>
                </Card>

                <Card className="p-5">
                  <div className="flex justify-between items-center mb-4">
                    <h2 className="font-display text-lg font-semibold text-text">
                      Recent Donations
                    </h2>
                    {loadingDonations && <Spinner size="sm" />}
                  </div>
                  <DonationTimeline data={recentDonations} />
                  <p className="text-text-muted text-xs font-mono mt-3 text-center">
                    Bubble size scales with MATIC amount
                  </p>
                </Card>
              </div>

              {allCampaigns.length > 0 && (
                <Card className="overflow-hidden">
                  <div className="px-5 py-4 border-b border-border">
                    <h2 className="font-display text-lg font-semibold text-text">
                      Campaign Balances
                    </h2>
                  </div>
                  <div className="divide-y divide-border">
                    {allCampaigns.slice(0, 8).map((c) => {
                      const raised = Number(c.totalRaised ?? 0);
                      const disbursed = Number(c.totalDisbursed ?? 0);
                      const escrow = raised - disbursed;
                      const disbursedPct =
                        raised > 0
                          ? Math.min(100, (disbursed / raised) * 100)
                          : 0;

                      return (
                        <div key={c.id} className="px-5 py-4">
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-3">
                              <span
                                className={[
                                  "w-2 h-2 rounded-full",
                                  c.active ? "bg-success" : "bg-text-muted",
                                ].join(" ")}
                              />
                              <span className="font-display font-semibold text-sm text-text">
                                {c.disasterTag ?? `Campaign #${c.id}`}
                              </span>
                            </div>
                            <div className="flex items-center gap-4 text-xs font-mono">
                              <span className="text-amber">
                                {formatMatic(raised, 2)} raised
                              </span>
                              <span className="text-cyan">
                                {formatMatic(escrow, 2)} in escrow
                              </span>
                            </div>
                          </div>
                          <div className="progress-track">
                            <div
                              className="progress-fill-cyan"
                              style={{ width: `${disbursedPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              )}
            </motion.div>
          </ScrollReveal>
        )}

        {activeSection === "donations" && (
          <ScrollReveal direction="up" amount={0.12}>
            <motion.div
              key="donations"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3 }}
            >
              <Card className="overflow-hidden">
                <div className="px-5 py-4 border-b border-border flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-text">
                      Donation Feed
                    </h2>
                    <p className="text-text-muted text-xs mt-0.5">
                      {recentDonations.length} most recent donations
                    </p>
                  </div>
                  <div className="status-dot live" />
                </div>

                {loadingDonations ? (
                  <div className="flex items-center justify-center py-16">
                    <Spinner size="lg" />
                  </div>
                ) : recentDonations.length === 0 ? (
                  <div className="py-16 text-center text-text-muted text-sm">
                    No donations recorded yet.
                  </div>
                ) : (
                  <div>
                    {recentDonations.map((d, i) => (
                      <DonationRow key={d.txHash ?? i} donation={d} index={i} />
                    ))}
                  </div>
                )}
              </Card>
            </motion.div>
          </ScrollReveal>
        )}

        {activeSection === "releases" && (
          <ScrollReveal direction="up" amount={0.12}>
            <motion.div
              key="releases"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3 }}
            >
              <Card className="overflow-hidden">
                <div className="px-5 py-4 border-b border-border">
                  <h2 className="font-display text-lg font-semibold text-text">
                    Fund Releases
                  </h2>
                  <p className="text-text-muted text-xs mt-0.5">
                    DAO-approved disbursements
                  </p>
                </div>

                {recentReleases.length === 0 ? (
                  <div className="py-16 text-center text-text-muted text-sm">
                    No releases recorded yet.
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {recentReleases.map((r, i) => (
                      <motion.div
                        key={r.proposalId ?? i}
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.04 }}
                        className="flex items-center gap-4 px-5 py-4"
                      >
                        <div
                          className={[
                            "w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0",
                            r.executed
                              ? "bg-success/10 border border-success/20"
                              : "bg-amber/10 border border-amber/20",
                          ].join(" ")}
                        >
                          <IconArrow
                            className={`w-4 h-4 ${
                              r.executed ? "text-success" : "text-amber"
                            }`}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-mono text-sm text-text">
                            {shortHash(String(r.proposalId ?? ""), 8)}
                          </p>
                          <p className="text-text-muted text-xs font-mono mt-0.5">
                            Campaign #{r.campaignId} ·{" "}
                            {formatDatetime(r.submittedAt)}
                          </p>
                        </div>
                        <div className="text-right flex-shrink-0 space-y-1">
                          <p className="font-mono text-sm font-semibold text-cyan">
                            {formatMatic(r.amount)} MATIC
                          </p>
                          <Badge variant={r.executed ? "success" : "amber"} dot>
                            {r.executed ? "Executed" : "Queued"}
                          </Badge>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </Card>
            </motion.div>
          </ScrollReveal>
        )}

        {activeSection === "map" && (
          <ScrollReveal direction="up" amount={0.12}>
            <motion.div
              key="map"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3 }}
            >
              <Card className="overflow-hidden">
                <div className="px-5 py-4 border-b border-border">
                  <h2 className="font-display text-lg font-semibold text-text">
                    Disaster Map
                  </h2>
                  <p className="text-text-muted text-xs mt-0.5">
                    GPS locations extracted from on-chain JPEG proof photos
                  </p>
                </div>
                <div className="p-5">
                  {(mapData?.data?.locations ?? []).length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-center space-y-2">
                      <p className="text-text-muted text-sm">
                        No geo-tagged proofs yet.
                      </p>
                      <p className="text-text-muted text-xs font-mono">
                        Upload JPEG photos with GPS EXIF data as proof to see
                        disaster locations here.
                      </p>
                    </div>
                  ) : (
                    <DisasterMap locations={mapData?.data?.locations ?? []} />
                  )}
                </div>
              </Card>
            </motion.div>
          </ScrollReveal>
        )}

        {activeSection === "lookup" && (
          <ScrollReveal direction="up" amount={0.12}>
            <motion.div
              key="lookup"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3 }}
            >
              <Card className="p-6 max-w-xl">
                <h2 className="font-display text-xl font-bold text-text mb-1">
                  Transaction Lookup
                </h2>
                <p className="text-text-muted text-sm mb-5">
                  Search for any ReliefChain donation by its transaction hash.
                </p>
                <TxLookup />
              </Card>
            </motion.div>
          </ScrollReveal>
        )}
      </div>
    </div>
  );
}
