/**
 * useProofAnchor.js — On-chain anchor hook for ProofRegistry.
 *
 * Calls ProofRegistry.anchorProof(proposalId, cid, contentHash) and tracks
 * the transaction lifecycle via useTransactionStatus.
 */

import { useCallback } from "react";
import { useContract } from "./useContract";
import { useTransactionStatus } from "./useTransactionStatus";

/**
 * @param {string} proposalId - The on-chain proposal ID (uint256 as string or hex)
 * @returns {{
 *   anchor: (cid: string, contentHash: string) => Promise<object|null>,
 *   status: string,
 *   txHash: string|null,
 *   receipt: object|null,
 *   error: string|null,
 *   reset: () => void,
 *   isAnchoring: boolean,
 * }}
 */
export function useProofAnchor(proposalId) {
  const contract = useContract("proofRegistry", true);
  const { send, status, txHash, receipt, error, reset } =
    useTransactionStatus();

  const anchor = useCallback(
    async (cid, contentHash) => {
      if (!contract)
        throw new Error(
          "ProofRegistry contract not available. Connect wallet.",
        );
      if (!proposalId) throw new Error("proposalId is required.");
      if (!cid || cid.trim() === "") throw new Error("IPFS CID is required.");
      if (!contentHash || contentHash.trim() === "")
        throw new Error("Content hash (bytes32) is required.");

      // contentHash from the backend is already a keccak256 hex string (0x + 64 hex chars)
      const hash32 =
        contentHash.startsWith("0x") && contentHash.length === 66
          ? contentHash
          : `0x${contentHash}`.padEnd(66, "0");

      return send(
        () => contract.anchorProof(proposalId, cid, hash32),
        "Proof anchor",
      );
    },
    [contract, proposalId, send],
  );

  return {
    anchor,
    status,
    txHash,
    receipt,
    error,
    reset,
    isAnchoring: status === "pending" || status === "mining",
  };
}
