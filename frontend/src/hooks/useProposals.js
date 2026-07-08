/**
 * useProposals.js — On-chain proposal interaction hooks.
 */

import { useCallback } from "react";
import { id as ethersId, Interface, parseEther } from "ethers";
import { useContract } from "./useContract";
import { useTransactionStatus } from "./useTransactionStatus";
import { VOTE_SUPPORT, DONATION_MANAGER_ABI } from "../lib/contracts";
import { CONTRACT_ADDRESSES } from "../lib/contracts";

/**
 * castVote — returns { castVote, status, txHash, receipt, error, reset }
 */
export function useCastVote() {
  const contract = useContract("daoGovernance", true);
  const { status, txHash, receipt, error, reset, send } =
    useTransactionStatus();

  const castVote = useCallback(
    async (proposalId, support, reason = "") => {
      if (!contract) return null;
      const supportInt =
        typeof support === "string" ? VOTE_SUPPORT[support] : support;
      const rec = await send(
        () =>
          reason
            ? contract.castVoteWithReason(
                BigInt(proposalId),
                supportInt,
                reason,
              )
            : contract.castVote(BigInt(proposalId), supportInt),
        `Vote (${
          typeof support === "string"
            ? support
            : ["Against", "For", "Abstain"][support]
        })`,
      );
      return rec;
    },
    [contract, send],
  );

  return { castVote, status, txHash, receipt, error, reset };
}

/**
 * useProposalState — reads on-chain proposal state + vote counts
 */
export function useProposalOnChain(proposalId) {
  const contract = useContract("daoGovernance", false);

  const fetchState = useCallback(async () => {
    if (!contract || !proposalId) return null;
    const [stateNum, votes] = await Promise.all([
      contract.state(BigInt(proposalId)),
      contract.proposalVotes(BigInt(proposalId)),
    ]);
    return {
      state: Number(stateNum),
      againstVotes: votes.againstVotes.toString(),
      forVotes: votes.forVotes.toString(),
      abstainVotes: votes.abstainVotes.toString(),
    };
  }, [contract, proposalId]);

  return { fetchState };
}

/**
 * useHasVoted — checks whether the connected address has voted
 */
export function useHasVoted(proposalId, voterAddress) {
  const contract = useContract("daoGovernance", false);

  const check = useCallback(async () => {
    if (!contract || !proposalId || !voterAddress) return false;
    return contract.hasVoted(BigInt(proposalId), voterAddress);
  }, [contract, proposalId, voterAddress]);

  return { check };
}

/**
 * useQueueProposal — queues a Succeeded proposal in the TimelockController.
 * targets/values/calldatas come from the stored proposal object.
 */
export function useQueueProposal() {
  const contract = useContract("daoGovernance", true);
  const { status, txHash, receipt, error, reset, send } =
    useTransactionStatus();

  const queue = useCallback(
    async (proposal) => {
      if (!contract) return null;
      const descHash = ethersId(proposal.description ?? "");
      return send(
        () =>
          contract.queue(
            proposal.targets,
            proposal.values,
            proposal.calldatas,
            descHash,
          ),
        "Queue proposal",
      );
    },
    [contract, send],
  );

  return { queue, status, txHash, receipt, error, reset };
}

/**
 * useExecuteProposal — executes a Queued proposal via the TimelockController.
 */
export function useExecuteProposal() {
  const contract = useContract("daoGovernance", true);
  const { status, txHash, receipt, error, reset, send } =
    useTransactionStatus();

  const execute = useCallback(
    async (proposal) => {
      if (!contract) return null;
      const descHash = ethersId(proposal.description ?? "");
      return send(
        () =>
          contract.execute(
            proposal.targets,
            proposal.values,
            proposal.calldatas,
            descHash,
          ),
        "Execute proposal",
      );
    },
    [contract, send],
  );

  return { execute, status, txHash, receipt, error, reset };
}

/**
 * useCreateCampaignProposal — proposes a new disaster campaign via governance.
 * Encodes DonationManager.createCampaign(tag) as the proposal calldata.
 */
export function useCreateCampaignProposal() {
  const contract = useContract("daoGovernance", true);
  const { status, txHash, receipt, error, reset, send } =
    useTransactionStatus();

  const createProposal = useCallback(
    async (disasterTag) => {
      if (!contract) return null;
      if (!disasterTag?.trim()) return null;
      const dmAddress = CONTRACT_ADDRESSES.donationManager;
      const dmIface = new Interface(DONATION_MANAGER_ABI);
      const calldata = dmIface.encodeFunctionData("createCampaign", [
        disasterTag.trim(),
      ]);
      const description = `Create disaster campaign: ${disasterTag.trim()} — ${new Date().toISOString()}`;
      return send(
        () => contract.propose([dmAddress], [0n], [calldata], description),
        "Create campaign proposal",
      );
    },
    [contract, send],
  );

  return { createProposal, status, txHash, receipt, error, reset };
}

/**
 * useCreateReleaseProposal — proposes a fund release after proof is anchored.
 * Encodes DonationManager.releaseFunds(...) as the proposal calldata.
 */
export function useCreateReleaseProposal() {
  const contract = useContract("daoGovernance", true);
  const { status, txHash, receipt, error, reset, send } =
    useTransactionStatus();

  const createProposal = useCallback(
    async ({
      campaignId,
      releaseId,
      beneficiary,
      amountWei,
      proofHash,
      description,
    }) => {
      if (!contract) return null;
      const dmAddress = CONTRACT_ADDRESSES.donationManager;
      const dmIface = new Interface(DONATION_MANAGER_ABI);
      const calldata = dmIface.encodeFunctionData("releaseFunds", [
        BigInt(campaignId),
        BigInt(releaseId),
        beneficiary,
        BigInt(amountWei),
        proofHash,
      ]);
      return send(
        () => contract.propose([dmAddress], [0n], [calldata], description),
        "Create release proposal",
      );
    },
    [contract, send],
  );

  return { createProposal, status, txHash, receipt, error, reset };
}
