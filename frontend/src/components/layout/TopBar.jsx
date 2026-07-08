/**
 * TopBar.jsx — Global top navigation bar.
 */

import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import WalletButton from "./WalletButton";
import { useWallet } from "../../context/WalletContext";

const NAV_LINKS = [
  { to: "/donate", label: "Donate" },
  { to: "/dao", label: "DAO Voting" },
  { to: "/track", label: "Fund Tracker" },
  { to: "/security", label: "Security" },
  { to: "/ngo", label: "NGO Dashboard" },
];

export default function TopBar() {
  const { pathname } = useLocation();
  const { targetChainName } = useWallet();
  const [theme, setTheme] = useState("light");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const isDark = document.documentElement.classList.contains("dark");
    setTheme(isDark ? "dark" : "light");
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    localStorage.setItem("rc-theme", next);
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-40 px-3 sm:px-6 pt-2">
      <div className="absolute inset-0 bg-void/70 backdrop-blur-xl border-b border-border/70" />

      <div className="relative max-w-7xl mx-auto">
        <div className="h-14 rounded-2xl border border-border/80 bg-surface/75 backdrop-blur-xl shadow-surface px-3 sm:px-4 flex items-center gap-4">
          <Link
            to="/"
            className="flex items-center gap-2.5 flex-shrink-0 group focus-ring rounded-lg"
          >
            <svg
              width="28"
              height="28"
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
              <polygon
                points="16,8 24,12 24,20 16,24 8,20 8,12"
                fill="currentColor"
                opacity="0.3"
              />
              <circle cx="16" cy="16" r="3" fill="currentColor" />
            </svg>
            <span className="font-display font-bold text-xl tracking-tight text-text group-hover:text-amber transition-colors">
              RELIEF<span className="text-amber">CHAIN</span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1.5 flex-1 justify-center">
            {NAV_LINKS.map(({ to, label }) => {
              const active = pathname.startsWith(to);
              return (
                <Link
                  key={to}
                  to={to}
                  className={[
                    "relative px-3.5 py-1.5 text-sm font-medium rounded-lg transition-colors focus-ring",
                    active
                      ? "text-text"
                      : "text-text-dim hover:text-text hover:bg-raised/70",
                  ].join(" ")}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-indicator"
                      className="absolute inset-0 rounded-lg border border-amber/30 bg-amber/10"
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 32,
                      }}
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2 sm:gap-2.5">
            <div className="hidden xl:flex items-center gap-1.5 text-xs font-mono text-text-muted px-2.5 py-1 rounded-full border border-border bg-raised/70">
              <span className="status-dot live" />
              <span>{targetChainName ?? "Polygon Amoy"}</span>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 rounded-xl border border-border bg-raised/70 hover:bg-raised text-text-dim hover:text-text transition-colors focus-ring"
              aria-label="Toggle theme"
              title={theme === "dark" ? "Switch to light" : "Switch to dark"}
            >
              {theme === "dark" ? (
                <svg
                  className="w-4 h-4 mx-auto"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.8}
                    d="M12 3v2.25m0 13.5V21m6.364-15.364-1.59 1.59M7.227 16.773l-1.591 1.591M21 12h-2.25M5.25 12H3m15.364 6.364-1.59-1.59M7.227 7.227 5.636 5.636M16.5 12a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z"
                  />
                </svg>
              ) : (
                <svg
                  className="w-4 h-4 mx-auto"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.8}
                    d="M21.752 15.002A9.718 9.718 0 0118 16c-5.385 0-9.75-4.365-9.75-9.75 0-1.309.258-2.557.726-3.698A9.752 9.752 0 003 12.25C3 17.634 7.365 22 12.75 22c3.397 0 6.389-1.739 8.002-4.373z"
                  />
                </svg>
              )}
            </button>

            <div className="hidden sm:block">
              <WalletButton />
            </div>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="md:hidden w-9 h-9 rounded-xl border border-border bg-raised/70 text-text-dim hover:text-text hover:bg-raised transition-colors focus-ring"
              aria-label="Toggle mobile navigation"
            >
              <svg
                className="w-4 h-4 mx-auto"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                {mobileOpen ? (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18 18 6M6 6l12 12"
                  />
                ) : (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 6h16M4 12h16M4 18h16"
                  />
                )}
              </svg>
            </button>
          </div>
        </div>

        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="md:hidden mt-2 rounded-2xl border border-border/80 bg-surface/90 backdrop-blur-xl shadow-surface p-3"
          >
            <nav className="grid grid-cols-2 gap-2">
              {NAV_LINKS.map(({ to, label }) => {
                const active = pathname.startsWith(to);
                return (
                  <Link
                    key={to}
                    to={to}
                    className={[
                      "px-3 py-2 rounded-xl text-sm font-medium border transition-colors",
                      active
                        ? "bg-amber/10 border-amber/30 text-amber"
                        : "bg-raised/60 border-border text-text-dim hover:text-text",
                    ].join(" ")}
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>
            <div className="mt-3 pt-3 border-t border-border">
              <WalletButton />
            </div>
          </motion.div>
        )}
      </div>
    </header>
  );
}
