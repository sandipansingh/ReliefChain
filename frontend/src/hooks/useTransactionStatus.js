/**
 * useTransactionStatus.js — Tracks the status of an on-chain transaction.
 *
 * Returns: { status, txHash, receipt, error, reset }
 * status: "idle" | "pending" | "mining" | "success" | "error"
 */

import { useState, useCallback } from "react";
import { useWallet } from "../context/WalletContext";
import toast from "react-hot-toast";
import { txExplorerUrl } from "../lib/formatters";

export function useTransactionStatus() {
  const { provider } = useWallet();
  const [status, setStatus] = useState("idle");
  const [txHash, setTxHash] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState(null);

  const reset = useCallback(() => {
    setStatus("idle");
    setTxHash(null);
    setReceipt(null);
    setError(null);
  }, []);

  /**
   * Wrap a contract call that returns a TransactionResponse.
   * @param {() => Promise<import("ethers").TransactionResponse>} fn
   * @param {string} [label] - display label for toast
   */
  const send = useCallback(
    async (fn, label = "Transaction") => {
      reset();
      setStatus("pending");
      const toastId = toast.loading(`Waiting for ${label} approval…`);
      try {
        const tx = await fn();
        setTxHash(tx.hash);
        setStatus("mining");
        toast.loading(`${label} mining…`, {
          id: toastId,
          duration: Infinity,
        });

        const rec = await tx.wait(1);
        setReceipt(rec);
        setStatus("success");
        toast.success(`${label} confirmed! ${txExplorerUrl(tx.hash)}`, {
          id: toastId,
          duration: 6000,
        });
        return rec;
      } catch (err) {
        const msg =
          err.code === "ACTION_REJECTED"
            ? `${label} rejected.`
            : err.reason ?? err.message ?? `${label} failed.`;
        setError(msg);
        setStatus("error");
        toast.error(msg, { id: toastId });
        return null;
      }
    },
    [reset],
  );

  return { status, txHash, receipt, error, reset, send };
}
