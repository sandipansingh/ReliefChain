/*
 * Blockchain event listener for ReliefChain.
 *
 * Polls contract events in batches and indexes them into the in-memory store.
 * No database required — all data lives in memory and resyncs on startup.
 */

import {
  getDonationManager,
  getNGORequestManager,
  getDAOGovernance,
  getProofRegistry,
  ProposalState,
  getBlock,
} from "./blockchain.js";
import { cacheDel } from "./cache.js";
import store from "../store/index.js";
import logger from "../utils/logger.js";

const BATCH_SIZE = 1000;
const POLL_INTERVAL_MS = 10_000;

let isRunning = false;
let pollTimer = null;

function getCursor(contractName, currentBlock) {
  return (
    store.cursors.get(contractName) ?? Math.max(0, currentBlock - BATCH_SIZE)
  );
}

function setCursor(contractName, blockNumber) {
  store.cursors.set(contractName, blockNumber);
}

async function processDonationEvents(fromBlock, toBlock) {
  const dm = getDonationManager();

  const campaignEvents = await dm.queryFilter(
    dm.filters.CampaignCreated(),
    fromBlock,
    toBlock,
  );
  for (const ev of campaignEvents) {
    const block = await getBlock(ev.blockNumber);
    const id = Number(ev.args.campaignId);
    // Always write on-chain data so seed placeholder values get overwritten
    // with the real tag + timestamps from the chain.
    if (
      !store.campaigns.has(id) ||
      (store.campaigns.get(id).txHash?.startsWith("0x") &&
        store.campaigns.get(id).blockNumber <= BigInt(1100))
    ) {
      store.campaigns.set(id, {
        id,
        disasterTag: ev.args.disasterTag,
        totalRaised: store.campaigns.get(id)?.totalRaised ?? "0",
        totalDisbursed: store.campaigns.get(id)?.totalDisbursed ?? "0",
        active: true,
        createdAt: new Date(Number(block.timestamp) * 1000),
        blockNumber: BigInt(ev.blockNumber),
        txHash: ev.transactionHash,
      });
      logger.info(`Indexed CampaignCreated #${id}: ${ev.args.disasterTag}`);
    }
  }

  const donatedEvents = await dm.queryFilter(
    dm.filters.Donated(),
    fromBlock,
    toBlock,
  );
  for (const ev of donatedEvents) {
    if (store.donations.find((d) => d.txHash === ev.transactionHash)) continue;
    const block = await getBlock(ev.blockNumber);
    store.donations.push({
      id: ev.transactionHash,
      campaignId: Number(ev.args.campaignId),
      donor: ev.args.donor.toLowerCase(),
      amount: ev.args.amount.toString(),
      token: "MATIC",
      isAnonymous: ev.args.isAnonymous,
      blockNumber: BigInt(ev.blockNumber),
      txHash: ev.transactionHash,
      logIndex: ev.index,
      timestamp: new Date(Number(block.timestamp) * 1000),
    });
    try {
      const campaign = await dm.getCampaign(Number(ev.args.campaignId));
      if (store.campaigns.has(Number(ev.args.campaignId))) {
        store.campaigns.get(Number(ev.args.campaignId)).totalRaised =
          campaign.totalRaised.toString();
      }
    } catch {}
    cacheDel(`campaign:${Number(ev.args.campaignId)}`);
    cacheDel("donation:stats");
  }

  const erc20Events = await dm.queryFilter(
    dm.filters.DonatedERC20(),
    fromBlock,
    toBlock,
  );
  for (const ev of erc20Events) {
    if (store.donations.find((d) => d.txHash === ev.transactionHash)) continue;
    const block = await getBlock(ev.blockNumber);
    store.donations.push({
      id: ev.transactionHash,
      campaignId: Number(ev.args.campaignId),
      donor: ev.args.donor.toLowerCase(),
      amount: ev.args.amount.toString(),
      token: ev.args.token,
      isAnonymous: ev.args.isAnonymous,
      blockNumber: BigInt(ev.blockNumber),
      txHash: ev.transactionHash,
      logIndex: ev.index,
      timestamp: new Date(Number(block.timestamp) * 1000),
    });
    cacheDel(`campaign:${Number(ev.args.campaignId)}`);
  }

  const deactivateEvents = await dm.queryFilter(
    dm.filters.CampaignDeactivated(),
    fromBlock,
    toBlock,
  );
  for (const ev of deactivateEvents) {
    const c = store.campaigns.get(Number(ev.args.campaignId));
    if (c) {
      c.active = false;
      cacheDel(`campaign:${Number(ev.args.campaignId)}`);
    }
  }

  const releaseEvents = await dm.queryFilter(
    dm.filters.FundsReleased(),
    fromBlock,
    toBlock,
  );
  for (const ev of releaseEvents) {
    if (store.releases.find((r) => r.txHash === ev.transactionHash)) continue;
    const block = await getBlock(ev.blockNumber);
    const proposalIdStr = ev.args.proposalId.toString();
    store.releases.push({
      id: ev.transactionHash,
      campaignId: Number(ev.args.campaignId),
      proposalId: proposalIdStr,
      beneficiary: ev.args.beneficiary.toLowerCase(),
      amount: ev.args.amount.toString(),
      executedAt: new Date(Number(block.timestamp) * 1000),
      blockNumber: BigInt(ev.blockNumber),
      txHash: ev.transactionHash,
    });
    if (store.proposals.has(proposalIdStr)) {
      store.proposals.get(proposalIdStr).state = "Executed";
    }
    try {
      const campaign = await dm.getCampaign(Number(ev.args.campaignId));
      if (store.campaigns.has(Number(ev.args.campaignId))) {
        store.campaigns.get(Number(ev.args.campaignId)).totalDisbursed =
          campaign.totalDisbursed.toString();
      }
    } catch {}
    cacheDel(`campaign:${Number(ev.args.campaignId)}`);
    logger.info(
      `FundsReleased: campaign #${ev.args.campaignId}, amount ${ev.args.amount}`,
    );
  }
}

async function processIdentityEvents(fromBlock, toBlock) {
  const nrm = getNGORequestManager();

  const regEvents = await nrm.queryFilter(
    nrm.filters.IdentityRegistered(),
    fromBlock,
    toBlock,
  );
  for (const ev of regEvents) {
    const block = await getBlock(ev.blockNumber);
    const wallet = ev.args.wallet.toLowerCase();
    store.identities.set(wallet, {
      id: ev.transactionHash,
      didHash: ev.args.didHash,
      wallet,
      verified: true,
      registeredAt: new Date(Number(block.timestamp) * 1000),
      revokedAt: null,
      blockNumber: BigInt(ev.blockNumber),
      txHash: ev.transactionHash,
    });
    logger.info(`Identity registered: ${ev.args.wallet}`);
  }

  const revokeEvents = await nrm.queryFilter(
    nrm.filters.IdentityRevoked(),
    fromBlock,
    toBlock,
  );
  for (const ev of revokeEvents) {
    const wallet = ev.args.wallet.toLowerCase();
    const identity = store.identities.get(wallet);
    if (identity) {
      identity.verified = false;
      identity.revokedAt = new Date();
    }
    logger.info(`Identity revoked: ${ev.args.wallet}`);
  }
}

async function processGovernanceEvents(fromBlock, toBlock) {
  const gov = getDAOGovernance();

  const createEvents = await gov.queryFilter(
    gov.filters.ProposalCreated(),
    fromBlock,
    toBlock,
  );
  for (const ev of createEvents) {
    const block = await getBlock(ev.blockNumber);
    const id = ev.args.proposalId.toString();
    if (!store.proposals.has(id)) {
      store.proposals.set(id, {
        id,
        proposer: ev.args.proposer.toLowerCase(),
        description: ev.args.description,
        targets: ev.args.targets.map((t) => t.toString()),
        values: ev.args.values.map((v) => v.toString()),
        calldatas: ev.args.calldatas,
        state: "Pending",
        voteStart: BigInt(ev.args.voteStart.toString()),
        voteEnd: BigInt(ev.args.voteEnd.toString()),
        forVotes: "0",
        againstVotes: "0",
        abstainVotes: "0",
        blockNumber: BigInt(ev.blockNumber),
        txHash: ev.transactionHash,
        createdAt: new Date(Number(block.timestamp) * 1000),
      });
      logger.info(`Proposal created: ${id}`);
    }
  }

  const voteEvents = await gov.queryFilter(
    gov.filters.VoteCast(),
    fromBlock,
    toBlock,
  );
  for (const ev of voteEvents) {
    const id = ev.args.proposalId.toString();
    const proposal = store.proposals.get(id);
    if (proposal) {
      const support = Number(ev.args.support);
      const weight = ev.args.weight.toString();
      if (support === 1)
        proposal.forVotes = (
          BigInt(proposal.forVotes) + BigInt(weight)
        ).toString();
      else if (support === 0)
        proposal.againstVotes = (
          BigInt(proposal.againstVotes) + BigInt(weight)
        ).toString();
      else
        proposal.abstainVotes = (
          BigInt(proposal.abstainVotes) + BigInt(weight)
        ).toString();
    }
  }

  for (const [evFilter, newState] of [
    [gov.filters.ProposalQueued(), "Queued"],
    [gov.filters.ProposalExecuted(), "Executed"],
    [gov.filters.ProposalCanceled(), "Canceled"],
  ]) {
    const events = await gov.queryFilter(evFilter, fromBlock, toBlock);
    for (const ev of events) {
      const proposal = store.proposals.get(ev.args.proposalId.toString());
      if (proposal) proposal.state = newState;
    }
  }
}

async function processProofEvents(fromBlock, toBlock) {
  const pr = getProofRegistry();
  const anchorEvents = await pr.queryFilter(
    pr.filters.ProofAnchored(),
    fromBlock,
    toBlock,
  );
  for (const ev of anchorEvents) {
    const block = await getBlock(ev.blockNumber);
    const id = ev.args.proposalId.toString();
    if (!store.proofs.has(id)) {
      store.proofs.set(id, {
        proposalId: id,
        ipfsCid: ev.args.cid,
        contentHash: ev.args.contentHash,
        submitter: ev.args.submitter.toLowerCase(),
        anchoredAt: new Date(Number(block.timestamp) * 1000),
        blockNumber: BigInt(ev.blockNumber),
        txHash: ev.transactionHash,
      });
      logger.info(`Proof anchored for proposal ${id}`);
    }
  }
}

async function pollEvents() {
  if (!isRunning) return;

  try {
    const { getProvider } = await import("./blockchain.js");
    const currentBlock = await getProvider().getBlockNumber();

    const contracts = [
      { name: "DonationManager", processor: processDonationEvents },
      { name: "NGORequestManager", processor: processIdentityEvents },
      { name: "DAOGovernance", processor: processGovernanceEvents },
      { name: "ProofRegistry", processor: processProofEvents },
    ];

    for (const { name, processor } of contracts) {
      const fromBlock = getCursor(name, currentBlock) + 1;
      if (fromBlock > currentBlock) continue;
      const toBlock = Math.min(fromBlock + BATCH_SIZE - 1, currentBlock);
      logger.debug(`Processing ${name} events: blocks ${fromBlock}-${toBlock}`);
      await processor(fromBlock, toBlock);
      setCursor(name, toBlock);
    }
  } catch (err) {
    logger.error("Event listener poll error:", err);
  }

  if (isRunning) {
    pollTimer = setTimeout(pollEvents, POLL_INTERVAL_MS);
  }
}

function startEventListener() {
  if (isRunning) return;
  isRunning = true;
  logger.info("Blockchain event listener started");
  // Delay first poll to avoid crash on startup when blockchain is unavailable
  pollTimer = setTimeout(pollEvents, POLL_INTERVAL_MS);
}

function stopEventListener() {
  isRunning = false;
  if (pollTimer) {
    clearTimeout(pollTimer);
    pollTimer = null;
  }
  logger.info("Blockchain event listener stopped");
}

export { startEventListener, stopEventListener };
