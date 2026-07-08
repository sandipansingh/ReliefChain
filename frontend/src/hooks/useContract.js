/**
 * useContract.js — Returns a typed ethers Contract bound to the connected
 * signer (write) or a fallback JSON-RPC provider (read-only).
 */

import { useMemo } from "react";
import { JsonRpcProvider } from "ethers";
import { useWallet } from "../context/WalletContext";
import { getContract, CONTRACT_ADDRESSES } from "../lib/contracts";

const RPC_URL = import.meta.env.VITE_RPC_URL ?? "https://polygon-rpc.com/";

function getFallbackProvider() {
  return new JsonRpcProvider(RPC_URL);
}

/**
 * @param {"donationManager"|"ngoRequestManager"|"daoGovernance"|"proofRegistry"} name
 * @param {boolean} [write=false] — use signer for write operations
 */
export function useContract(name, write = false) {
  const { signer, provider } = useWallet();

  return useMemo(() => {
    if (!CONTRACT_ADDRESSES[name]) return null;
    const signerOrProvider = write
      ? signer ?? null
      : provider ?? getFallbackProvider();
    if (!signerOrProvider) return null;
    try {
      return getContract(name, signerOrProvider);
    } catch {
      return null;
    }
  }, [name, write, signer, provider]);
}
