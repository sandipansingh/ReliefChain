/**
 * AddressTag.jsx — Truncated address with copy-to-clipboard.
 */

import { useState, useCallback } from "react";
import { shortAddress, addressExplorerUrl } from "../../lib/formatters";

export default function AddressTag({ address, link = true, className = "" }) {
  const [copied, setCopied] = useState(false);

  const copy = useCallback(
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      navigator.clipboard.writeText(address).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      });
    },
    [address],
  );

  const display = shortAddress(address);

  const inner = (
    <span className="font-mono text-sm tracking-wide">{display}</span>
  );

  return (
    <span
      className={["inline-flex items-center gap-1.5 group", className].join(
        " ",
      )}
    >
      {link ? (
        <a
          href={addressExplorerUrl(address)}
          target="_blank"
          rel="noopener noreferrer"
          className="text-text-dim hover:text-cyan transition-colors"
        >
          {inner}
        </a>
      ) : (
        <span className="text-text-dim">{inner}</span>
      )}
      <button
        type="button"
        onClick={copy}
        className="opacity-0 group-hover:opacity-100 transition-opacity text-text-muted hover:text-amber text-xs p-0.5 rounded focus-ring"
        title={copied ? "Copied!" : "Copy address"}
        aria-label="Copy address"
      >
        {copied ? (
          <svg
            className="w-3.5 h-3.5 text-success"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M5 13l4 4L19 7"
            />
          </svg>
        ) : (
          <svg
            className="w-3.5 h-3.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
            />
          </svg>
        )}
      </button>
    </span>
  );
}
