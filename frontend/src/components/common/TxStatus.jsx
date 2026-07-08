/**
 * TxStatus.jsx — Transaction status panel (pending / mining / success / error).
 */

import { motion, AnimatePresence } from "framer-motion";
import Spinner from "./Spinner";
import { shortHash, txExplorerUrl } from "../../lib/formatters";

const STATUS_CONFIG = {
  pending: {
    icon: <Spinner size="md" color="amber" />,
    label: "Awaiting approval",
    color: "border-amber/30 bg-amber/5",
    textColor: "text-amber",
  },
  mining: {
    icon: <Spinner size="md" color="cyan" />,
    label: "Mining transaction",
    color: "border-cyan/30 bg-cyan/5",
    textColor: "text-cyan",
  },
  success: {
    icon: <span className="text-success text-xl">&#10003;</span>,
    label: "Confirmed",
    color: "border-success/30 bg-success/5",
    textColor: "text-success",
  },
  error: {
    icon: <span className="text-ember text-xl">&#10007;</span>,
    label: "Failed",
    color: "border-ember/30 bg-ember/5",
    textColor: "text-ember",
  },
};

export default function TxStatus({ status, txHash, error, className = "" }) {
  if (status === "idle") return null;

  const cfg = STATUS_CONFIG[status];

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        className={[
          "flex items-start gap-3 border rounded-xl p-4 font-mono text-sm shadow-surface",
          cfg.color,
          className,
        ].join(" ")}
      >
        <span className="mt-0.5">{cfg.icon}</span>
        <div className="flex-1 min-w-0">
          <p className={["font-semibold", cfg.textColor].join(" ")}>
            {cfg.label}
          </p>
          {txHash && (
            <a
              href={txExplorerUrl(txHash)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-text-dim hover:text-cyan transition-colors block mt-1 truncate"
            >
              {shortHash(txHash, 10)}
            </a>
          )}
          {error && <p className="text-ember/80 mt-1 break-words">{error}</p>}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
