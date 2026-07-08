/**
 * Landing.jsx — Hero + stats + featured campaigns + how-it-works.
 *
 * Design: Full-bleed dark hero with animated grid, large Barlow Condensed
 * display text, amber accents, and staggered fade-up entrance animation.
 */

import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import {
  donations as donationsApi,
  campaigns as campaignsApi,
} from "../lib/api";
import { formatMatic, formatCount, formatDate } from "../lib/formatters";
import Button from "../components/common/Button";
import Card from "../components/common/Card";
import StatCard from "../components/common/StatCard";
import ScrollReveal from "../components/common/ScrollReveal";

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
      <path d="M12 6v1m0 10v1M9 12h6" strokeLinecap="round" />
    </svg>
  );
}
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
        d="M12 3L4 7v5c0 5.25 3.5 9.74 8 11 4.5-1.26 8-5.75 8-11V7l-8-4z"
        strokeLinejoin="round"
      />
    </svg>
  );
}
function IconVote({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      viewBox="0 0 24 24"
    >
      <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="3" y="5" width="18" height="14" rx="2" />
    </svg>
  );
}
function IconGlobe({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      viewBox="0 0 24 24"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3a14.5 14.5 0 010 18M3 12h18" />
    </svg>
  );
}

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.55,
      delay: i * 0.12,
      ease: [0.25, 0.46, 0.45, 0.94],
    },
  }),
};

const stagger = {
  visible: { transition: { staggerChildren: 0.1 } },
};

function HowItWorksStep({ number, icon: Icon, title, description, delay = 0 }) {
  return (
    <motion.div
      variants={fadeUp}
      custom={delay}
      className="relative flex flex-col items-center text-center"
    >
      <div className="relative mb-5">
        <div className="w-14 h-14 rounded-xl bg-raised border border-border-bright flex items-center justify-center">
          <Icon className="w-6 h-6 text-amber" />
        </div>
        <span className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-amber text-void text-xs font-mono font-bold flex items-center justify-center">
          {number}
        </span>
      </div>
      <h3 className="font-display font-semibold text-lg text-text mb-2">
        {title}
      </h3>
      <p className="text-text-muted text-sm leading-relaxed max-w-[200px]">
        {description}
      </p>
    </motion.div>
  );
}

function CampaignCard({ campaign }) {
  const raised = Number(campaign.totalRaised ?? 0);
  const tag = campaign.disasterTag ?? campaign.tag ?? "—";

  return (
    <motion.div
      variants={fadeUp}
      whileHover={{ y: -3 }}
      transition={{ duration: 0.15 }}
    >
      <Link to={`/donate?campaign=${campaign.id}`}>
        <Card className="p-5 h-full transition-all hover:border-border-bright">
          <div className="flex items-start justify-between mb-3">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber/10 border border-amber/30 text-amber text-xs font-mono uppercase tracking-wider">
              {tag}
            </span>
            <span
              className={[
                "text-xs font-mono px-2 py-0.5 rounded-full",
                campaign.active
                  ? "bg-success/10 text-success border border-success/20"
                  : "bg-raised text-text-muted border border-border",
              ].join(" ")}
            >
              {campaign.active ? "Active" : "Closed"}
            </span>
          </div>

          <h3 className="font-display text-lg font-semibold text-text mb-4 leading-tight">
            {tag}
          </h3>

          <div className="space-y-2 mt-auto">
            <div className="flex justify-between text-sm">
              <span className="text-text-muted">Raised</span>
              <span className="font-mono text-amber font-semibold">
                {formatMatic(raised)} MATIC
              </span>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill-amber"
                style={{ width: `${Math.min(100, (raised / 5e21) * 100)}%` }}
              />
            </div>
            <p className="text-xs text-text-muted">
              Campaign #{campaign.id} · {formatDate(campaign.createdAt)}
            </p>
          </div>
        </Card>
      </Link>
    </motion.div>
  );
}

export default function Landing() {
  const { data: statsData } = useQuery({
    queryKey: ["donation-stats"],
    queryFn: () => donationsApi.stats(),
    staleTime: 30_000,
  });

  const { data: campaignsData } = useQuery({
    queryKey: ["campaigns", { page: 1, pageSize: 3 }],
    queryFn: () => campaignsApi.list({ page: 1, pageSize: 3 }),
    staleTime: 60_000,
  });

  const stats = statsData?.data ?? {};
  const featuredCampaigns =
    campaignsData?.data?.campaigns ?? campaignsData?.data ?? [];

  return (
    <div className="relative overflow-hidden">
      <section className="relative min-h-[92dvh] flex flex-col items-center justify-center px-6 py-24">
        <div className="absolute inset-0 bg-grid opacity-30 pointer-events-none" />

        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(ellipse 60% 50% at 50% 40%, #f59e0b0a 0%, transparent 70%)",
          }}
        />

        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div
            className="w-[600px] h-[600px] rounded-full border border-border/30"
            style={{ animation: "spin 40s linear infinite" }}
          />
          <div
            className="absolute w-[800px] h-[800px] rounded-full border border-amber/5"
            style={{ animation: "spin 60s linear infinite reverse" }}
          />
        </div>

        <motion.div
          className="relative max-w-4xl mx-auto text-center"
          initial="hidden"
          animate="visible"
          variants={stagger}
        >
          <motion.div
            variants={fadeUp}
            custom={0}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-amber/30 bg-amber/5 mb-8"
          >
            <span className="status-dot live" />
            <span className="text-amber text-sm font-mono tracking-wide">
              Built on Polygon · DAO-Governed
            </span>
          </motion.div>

          <motion.h1
            variants={fadeUp}
            custom={1}
            className="font-display text-[clamp(3rem,8vw,7rem)] font-black leading-none tracking-tight text-text mb-6"
          >
            DISASTER RELIEF
            <br />
            <span className="text-amber">WITHOUT BORDERS</span>
          </motion.h1>

          <motion.p
            variants={fadeUp}
            custom={2}
            className="text-text-dim text-lg sm:text-xl max-w-2xl mx-auto mb-10 leading-relaxed"
          >
            On-chain escrow. IPFS proof. DAO governance. Every donation tracked,
            every release verified.
          </motion.p>

          <motion.div
            variants={fadeUp}
            custom={3}
            className="flex flex-wrap items-center justify-center gap-4"
          >
            <Link to="/donate">
              <Button
                variant="amber"
                size="lg"
                className="font-display text-lg tracking-wide px-8"
              >
                Donate Now
              </Button>
            </Link>
            <Link to="/track">
              <Button
                variant="outline"
                size="lg"
                className="font-display text-lg tracking-wide px-8"
              >
                Track Funds
              </Button>
            </Link>
          </motion.div>
        </motion.div>

        {/* Scroll cue */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 2 }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 text-text-muted"
        >
          <span className="text-xs font-mono tracking-widest">SCROLL</span>
          <motion.div
            animate={{ y: [0, 6, 0] }}
            transition={{ repeat: Infinity, duration: 1.6, ease: "easeInOut" }}
            className="w-px h-6 bg-gradient-to-b from-text-muted to-transparent"
          />
        </motion.div>
      </section>

      <section className="border-y border-border bg-deep/60 backdrop-blur-sm py-8 px-6">
        <ScrollReveal className="max-w-5xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-6">
          {[
            {
              label: "Total Raised",
              value: stats.totalRaisedMatic
                ? parseFloat(formatMatic(stats.totalRaisedMatic))
                : 0,
              unit: "MATIC",
              accent: "amber",
            },
            {
              label: "Campaigns",
              value: stats.campaignCount ?? 0,
              accent: "cyan",
            },
            {
              label: "Donors",
              value: stats.uniqueDonors ?? 0,
              accent: "success",
            },
            {
              label: "Disbursed",
              value: stats.totalDisbursedMatic
                ? parseFloat(formatMatic(stats.totalDisbursedMatic))
                : 0,
              unit: "MATIC",
              accent: "ember",
            },
          ].map((s) => (
            <StatCard key={s.label} {...s} />
          ))}
        </ScrollReveal>
      </section>

      {featuredCampaigns.length > 0 && (
        <section className="py-20 px-6">
          <div className="max-w-5xl mx-auto">
            <ScrollReveal>
              <motion.div
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, margin: "-80px" }}
                variants={stagger}
              >
                <motion.h2
                  variants={fadeUp}
                  className="font-display text-4xl font-bold text-text mb-2"
                >
                  ACTIVE CAMPAIGNS
                </motion.h2>
                <motion.p
                  variants={fadeUp}
                  custom={1}
                  className="text-text-muted mb-10"
                >
                  Every contribution is held in smart-contract escrow and
                  released only by DAO vote.
                </motion.p>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {featuredCampaigns.slice(0, 3).map((c, i) => (
                    <CampaignCard key={c.id ?? i} campaign={c} />
                  ))}
                </div>

                <div className="mt-8 flex justify-center">
                  <Link to="/donate">
                    <Button variant="outline" size="md">
                      View All Campaigns
                    </Button>
                  </Link>
                </div>
              </motion.div>
            </ScrollReveal>
          </div>
        </section>
      )}

      <section className="py-20 px-6 bg-deep/40 border-t border-border">
        <div className="max-w-5xl mx-auto">
          <ScrollReveal>
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, margin: "-80px" }}
              variants={stagger}
            >
              <motion.h2
                variants={fadeUp}
                className="font-display text-4xl font-bold text-text text-center mb-2"
              >
                HOW IT WORKS
              </motion.h2>
              <motion.p
                variants={fadeUp}
                custom={1}
                className="text-text-muted text-center mb-16"
              >
                Four steps. Full transparency. Zero trust required.
              </motion.p>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8 relative">
                {/* Connector line */}
                <div className="hidden lg:block absolute top-7 left-[12.5%] right-[12.5%] h-px bg-gradient-to-r from-transparent via-border to-transparent" />
                {[
                  {
                    number: 1,
                    icon: IconCoin,
                    title: "Donate",
                    description:
                      "Send MATIC to an active crisis campaign. Funds lock in escrow.",
                  },
                  {
                    number: 2,
                    icon: IconGlobe,
                    title: "NGO Submits Proof",
                    description:
                      "Verified NGO uploads evidence to IPFS and submits proof hash on-chain.",
                  },
                  {
                    number: 3,
                    icon: IconVote,
                    title: "DAO Votes",
                    description:
                      "SSI-verified members vote on fund release proposals. 10% quorum required.",
                  },
                  {
                    number: 4,
                    icon: IconShield,
                    title: "Funds Released",
                    description:
                      "TimelockController executes the transfer. Double-spend protected.",
                  },
                ].map((step) => (
                  <HowItWorksStep key={step.number} {...step} />
                ))}
              </div>
            </motion.div>
          </ScrollReveal>
        </div>
      </section>

      <footer className="border-t border-border py-10 px-6">
        <ScrollReveal
          className="max-w-5xl mx-auto"
          amount={0.15}
          margin="-40px"
        >
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <svg
                width="22"
                height="22"
                viewBox="0 0 32 32"
                className="text-amber"
                fill="none"
              >
                <polygon
                  points="16,2 30,9 30,23 16,30 2,23 2,9"
                  stroke="currentColor"
                  strokeWidth="2"
                  fill="none"
                />
                <circle cx="16" cy="16" r="3" fill="currentColor" />
              </svg>
              <span className="font-display font-bold text-sm text-text-dim">
                RELIEFCHAIN
              </span>
            </div>
            <p className="text-text-muted text-xs font-mono">
              Built on Polygon · IPFS · OpenZeppelin Governor
            </p>
            <div className="flex gap-4 text-xs font-mono text-text-muted">
              <Link to="/track" className="hover:text-amber transition-colors">
                Fund Tracker
              </Link>
              <Link to="/dao" className="hover:text-amber transition-colors">
                DAO
              </Link>
              <Link to="/donate" className="hover:text-amber transition-colors">
                Donate
              </Link>
            </div>
          </div>
        </ScrollReveal>
      </footer>
    </div>
  );
}
