/**
 * formatters.js — Shared formatting utilities.
 */

import { formatEther, formatUnits } from "ethers";

export function shortAddress(address = "") {
  if (!address || address.length < 10) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function shortHash(hash = "", chars = 8) {
  if (!hash || hash.length < chars * 2) return hash;
  return `${hash.slice(0, chars + 2)}…${hash.slice(-chars)}`;
}

export function formatMatic(wei, decimals = 4) {
  if (wei == null) return "—";
  try {
    const eth = parseFloat(formatEther(BigInt(wei)));
    return eth.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: decimals,
    });
  } catch {
    return "—";
  }
}

export function formatTokenAmount(
  amount,
  tokenDecimals = 18,
  displayDecimals = 4,
) {
  if (amount == null) return "—";
  try {
    const val = parseFloat(formatUnits(BigInt(amount), tokenDecimals));
    return val.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: displayDecimals,
    });
  } catch {
    return "—";
  }
}

export function formatUSD(amount) {
  if (amount == null) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCount(n) {
  if (n == null) return "—";
  return new Intl.NumberFormat("en-US", { notation: "compact" }).format(n);
}

export function formatDate(ts) {
  if (!ts) return "—";
  const d = new Date(typeof ts === "number" && ts < 1e12 ? ts * 1000 : ts);
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatDatetime(ts) {
  if (!ts) return "—";
  const d = new Date(typeof ts === "number" && ts < 1e12 ? ts * 1000 : ts);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatTimeAgo(ts) {
  if (!ts) return "—";
  const d = new Date(typeof ts === "number" && ts < 1e12 ? ts * 1000 : ts);
  const seconds = Math.floor((Date.now() - d.getTime()) / 1000);
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export function pct(numerator, denominator) {
  if (!denominator || denominator === 0n) return 0;
  const n = typeof numerator === "bigint" ? Number(numerator) : numerator;
  const d = typeof denominator === "bigint" ? Number(denominator) : denominator;
  return Math.min(100, Math.round((n / d) * 100));
}

export function txExplorerUrl(txHash) {
  const base = import.meta.env.VITE_EXPLORER_URL ?? "https://polygonscan.com";
  return `${base}/tx/${txHash}`;
}

export function addressExplorerUrl(address) {
  const base = import.meta.env.VITE_EXPLORER_URL ?? "https://polygonscan.com";
  return `${base}/address/${address}`;
}
