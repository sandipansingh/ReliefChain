/**
 * AppLayout.jsx — Shell layout that wraps authenticated pages.
 */

import { useEffect } from "react";
import { Outlet } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import TopBar from "./TopBar";

export default function AppLayout() {
  useEffect(() => {
    const stored = localStorage.getItem("rc-theme");
    const prefersDark = window.matchMedia(
      "(prefers-color-scheme: dark)",
    ).matches;
    const mode =
      stored === "light" || stored === "dark"
        ? stored
        : prefersDark
        ? "dark"
        : "light";

    document.documentElement.classList.toggle("dark", mode === "dark");
  }, []);

  return (
    <div className="min-h-dvh bg-void font-body relative text-text">
      <div
        className="fixed inset-0 pointer-events-none bg-dots opacity-40 dark:opacity-45"
        aria-hidden="true"
      />
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(60% 48% at 8% -15%, rgb(var(--color-cyan) / 0.08), transparent 70%), radial-gradient(50% 45% at 92% -20%, rgb(var(--color-amber) / 0.08), transparent 72%)",
        }}
        aria-hidden="true"
      />

      <TopBar />

      <main className="relative pt-16 section-fade-in">
        <Outlet />
      </main>

      <Toaster
        position="bottom-right"
        toastOptions={{
          style: {
            background: "rgb(var(--color-surface))",
            color: "rgb(var(--color-text))",
            border: "1px solid rgb(var(--color-border))",
            borderRadius: "12px",
            boxShadow: "var(--shadow-surface)",
            fontFamily: "Barlow, sans-serif",
            fontSize: "14px",
          },
          success: {
            iconTheme: { primary: "#16a34a", secondary: "#ffffff" },
          },
          error: {
            iconTheme: { primary: "#dc2626", secondary: "#ffffff" },
          },
          loading: {
            iconTheme: { primary: "#d97706", secondary: "#ffffff" },
          },
        }}
      />
    </div>
  );
}
