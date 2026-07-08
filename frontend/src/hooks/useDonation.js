/**
 * useDonation.js — Encapsulates the full native-MATIC donation flow:
 *   validate input → request wallet approval → wait for mining → refresh.
 */

import { useState, useCallback } from "react";
import { parseEther } from "ethers";
import { useContract } from "./useContract";
import { useTransactionStatus } from "./useTransactionStatus";

export function useDonation() {
  const contract = useContract("donationManager", true);
  const { status, txHash, receipt, error, reset, send } =
    useTransactionStatus();
  const [validationError, setValidationError] = useState(null);

  const donate = useCallback(
    async ({ campaignId, amountEth, isAnonymous = false }) => {
      setValidationError(null);

      const amount = parseFloat(amountEth);
      if (!campaignId || isNaN(amount) || amount <= 0) {
        setValidationError("Enter a valid donation amount.");
        return null;
      }
      if (!contract) {
        setValidationError("Wallet not connected or contract unavailable.");
        return null;
      }

      const rec = await send(
        () =>
          contract.donate(BigInt(campaignId), isAnonymous, {
            value: parseEther(amountEth.toString()),
          }),
        "Donation",
      );
      return rec;
    },
    [contract, send],
  );

  return { donate, status, txHash, receipt, error, validationError, reset };
}
