/**
 * WalletButton.jsx — Connect / display MetaMask wallet state.
 */

import { motion, AnimatePresence } from "framer-motion";
import { useWallet } from "../../context/WalletContext";
import { useAuth } from "../../context/AuthContext";
import { shortAddress } from "../../lib/formatters";
import Button from "../common/Button";

export default function WalletButton() {
  const {
    address,
    connecting,
    connect,
    connectWithPicker,
    disconnect,
    isPolygon,
    targetChainName,
    switchToPolygon,
  } = useWallet();
  const { isAuthenticated, isNGO, signing, signIn, signOut } = useAuth();

  if (connecting) {
    return (
      <Button variant="outline" size="sm" loading disabled>
        Connecting…
      </Button>
    );
  }

  if (!address) {
    return (
      <Button onClick={connect} variant="amber" size="sm">
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
          <path d="M21 18v1a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h14a2 2 0 012 2v1" />
          <polyline
            points="15 3 21 9 15 15"
            stroke="currentColor"
            fill="none"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="9"
            y1="12"
            x2="21"
            y2="12"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
        Connect Wallet
      </Button>
    );
  }

  if (!isPolygon) {
    return (
      <Button onClick={switchToPolygon} variant="danger" size="sm">
        Switch to {targetChainName}
      </Button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <AnimatePresence>
        {isNGO && (
          <motion.span
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success/10 border border-success/35 text-success text-[11px] font-mono"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse-slow" />
            NGO Verified
          </motion.span>
        )}
      </AnimatePresence>

      <div className="relative group">
        <button
          className="flex items-center gap-2 px-3 py-2 rounded-xl border border-border hover:border-amber/45 bg-surface/80 transition-all text-sm font-mono text-text-dim hover:text-text focus-ring"
          title={address}
        >
          <span className="w-2 h-2 rounded-full bg-success animate-pulse-slow" />
          {shortAddress(address)}
        </button>

        <div className="absolute right-0 top-full mt-2 w-56 bg-surface border border-border rounded-2xl shadow-surface opacity-0 pointer-events-none group-focus-within:opacity-100 group-focus-within:pointer-events-auto hover:opacity-100 hover:pointer-events-auto transition-all z-50 overflow-hidden">
          <div className="p-3 border-b border-border">
            <p className="text-xs text-text-muted font-mono uppercase tracking-widest mb-0.5">
              Connected
            </p>
            <p className="text-sm font-mono text-text break-all">{address}</p>
          </div>
          <div className="p-2 space-y-0.5">
            {!isAuthenticated ? (
              <button
                onClick={signIn}
                disabled={signing}
                className="w-full text-left px-3 py-2 text-sm text-amber hover:bg-amber/10 rounded-lg transition-colors"
              >
                {signing ? "Signing…" : "Sign In (SIWE)"}
              </button>
            ) : (
              <button
                onClick={signOut}
                className="w-full text-left px-3 py-2 text-sm text-text-dim hover:bg-raised rounded-lg transition-colors"
              >
                Sign Out
              </button>
            )}
            <button
              onClick={connectWithPicker}
              className="w-full text-left px-3 py-2 text-sm text-text-muted hover:bg-raised rounded-lg transition-colors"
            >
              Switch Account
            </button>
            <button
              onClick={disconnect}
              className="w-full text-left px-3 py-2 text-sm text-ember hover:bg-ember/10 rounded-lg transition-colors"
            >
              Disconnect
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
