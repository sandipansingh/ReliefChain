import { ethers } from "ethers";
import config from "../config/index.js";
import {
  DonationManagerABI,
  NGORequestManagerABI,
  DAOGovernanceABI,
  ProofRegistryABI,
  FundReleaseManagerABI,
  ReputationManagerABI,
} from "../config/abis.js";
import logger from "../utils/logger.js";

let provider;
let signer;

// Contract instances (lazy-initialized)
let donationManager;
let ngoRequestManager;
let daoGovernance;
let proofRegistry;
let fundReleaseManager;
let reputationManager;

/**
 * Get a JSON-RPC provider with connection pooling.
 */
function getProvider() {
  if (!provider) {
    provider = new ethers.JsonRpcProvider(
      config.blockchain.rpcUrl,
      config.blockchain.chainId,
      {
        staticNetwork: true,
        batchMaxCount: 10,
      },
    );
    logger.info(
      `Blockchain provider connected: chainId=${config.blockchain.chainId}`,
    );
  }
  return provider;
}

/**
 * Get the backend relay signer (for meta-transactions / relaying).
 * Used only for non-custodial relay operations, NOT for holding user funds.
 */
function getSigner() {
  if (!signer) {
    if (!config.blockchain.relayPrivateKey) {
      throw new Error("RELAY_PRIVATE_KEY not configured");
    }
    signer = new ethers.Wallet(
      config.blockchain.relayPrivateKey,
      getProvider(),
    );
    logger.info(`Relay signer loaded: ${signer.address}`);
  }
  return signer;
}

/**
 * Get read-only contract instances (no signer needed).
 */
function getDonationManager() {
  if (!donationManager) {
    donationManager = new ethers.Contract(
      config.contracts.donationManager,
      DonationManagerABI,
      getProvider(),
    );
  }
  return donationManager;
}

function getNGORequestManager() {
  if (!ngoRequestManager) {
    ngoRequestManager = new ethers.Contract(
      config.contracts.ngoRequestManager,
      NGORequestManagerABI,
      getProvider(),
    );
  }
  return ngoRequestManager;
}

function getDAOGovernance() {
  if (!daoGovernance) {
    daoGovernance = new ethers.Contract(
      config.contracts.daoGovernance,
      DAOGovernanceABI,
      getProvider(),
    );
  }
  return daoGovernance;
}

function getProofRegistry() {
  if (!proofRegistry) {
    proofRegistry = new ethers.Contract(
      config.contracts.proofRegistry,
      ProofRegistryABI,
      getProvider(),
    );
  }
  return proofRegistry;
}

function getFundReleaseManager() {
  if (!fundReleaseManager) {
    fundReleaseManager = new ethers.Contract(
      config.contracts.fundReleaseManager,
      FundReleaseManagerABI,
      getProvider(),
    );
  }
  return fundReleaseManager;
}

function getReputationManager() {
  if (!reputationManager) {
    reputationManager = new ethers.Contract(
      config.contracts.reputationManager,
      ReputationManagerABI,
      getProvider(),
    );
  }
  return reputationManager;
}

/**
 * Proposal state enum matching OpenZeppelin Governor.
 */
const ProposalState = {
  0: "Pending",
  1: "Active",
  2: "Canceled",
  3: "Defeated",
  4: "Succeeded",
  5: "Queued",
  6: "Expired",
  7: "Executed",
};

/**
 * Get current block number.
 */
async function getBlockNumber() {
  return getProvider().getBlockNumber();
}

/**
 * Get block details.
 */
async function getBlock(blockNumber) {
  return getProvider().getBlock(blockNumber);
}

export {
  getProvider,
  getSigner,
  getDonationManager,
  getNGORequestManager,
  getDAOGovernance,
  getProofRegistry,
  getFundReleaseManager,
  getReputationManager,
  ProposalState,
  getBlockNumber,
  getBlock,
};
