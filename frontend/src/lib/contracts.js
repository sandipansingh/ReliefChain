/**
 * contracts.js — ethers.js contract definitions and helper factories.
 *
 * Contract addresses are read from environment variables.
 * Call getContract(name, signerOrProvider) to get a typed Contract instance.
 */

import { Contract } from "ethers";

export const DONATION_MANAGER_ABI = [
  "function campaigns(uint256 campaignId) view returns (uint96 totalRaised, uint96 totalDisbursed, bool active, uint48 createdAt, string disasterTag)",
  "function campaignCount() view returns (uint48)",
  "function totalDonations() view returns (uint256)",
  "function campaignTokenBalances(uint256, address) view returns (uint256)",
  "function proposalExecuted(uint256) view returns (bool)",
  "function allowedTokens(address) view returns (bool)",
  "function donate(uint256 campaignId, bool isAnonymous) payable",
  "function donateERC20(uint256 campaignId, address token, uint256 amount, bool isAnonymous)",
  "event CampaignCreated(uint256 indexed campaignId, string disasterTag)",
  "event Donated(uint256 indexed campaignId, address indexed donor, uint256 amount, bool isAnonymous)",
  "event DonatedERC20(uint256 indexed campaignId, address indexed donor, address indexed token, uint256 amount, bool isAnonymous)",
  "event FundsReleased(uint256 indexed campaignId, uint256 indexed proposalId, address indexed beneficiary, uint256 amount)",
];

export const NGO_REQUEST_MANAGER_ABI = [
  "function isVerified(address) view returns (bool)",
  "function totalVerified() view returns (uint256)",
  "function didToAddress(bytes32) view returns (address)",
  "function addressToDid(address) view returns (bytes32)",
  "event IdentityRegistered(bytes32 indexed didHash, address indexed wallet)",
  "event IdentityRevoked(bytes32 indexed didHash, address indexed wallet)",
];

export const DAO_GOVERNANCE_ABI = [
  "function state(uint256 proposalId) view returns (uint8)",
  "function proposalVotes(uint256 proposalId) view returns (uint256 againstVotes, uint256 forVotes, uint256 abstainVotes)",
  "function hasVoted(uint256 proposalId, address account) view returns (bool)",
  "function proposalSnapshot(uint256 proposalId) view returns (uint256)",
  "function proposalDeadline(uint256 proposalId) view returns (uint256)",
  "function quorum(uint256 blockNumber) view returns (uint256)",
  "function votingDelay() view returns (uint256)",
  "function votingPeriod() view returns (uint256)",
  "function hashProposal(address[] targets, uint256[] values, bytes[] calldatas, bytes32 descriptionHash) pure returns (uint256)",
  "function propose(address[] targets, uint256[] values, bytes[] calldatas, string description) returns (uint256)",
  "function castVote(uint256 proposalId, uint8 support) returns (uint256)",
  "function castVoteWithReason(uint256 proposalId, uint8 support, string reason) returns (uint256)",
  "function queue(address[] targets, uint256[] values, bytes[] calldatas, bytes32 descriptionHash) returns (uint256)",
  "function execute(address[] targets, uint256[] values, bytes[] calldatas, bytes32 descriptionHash) payable returns (uint256)",
  "event ProposalCreated(uint256 proposalId, address proposer, address[] targets, uint256[] values, string[] signatures, bytes[] calldatas, uint256 voteStart, uint256 voteEnd, string description)",
  "event VoteCast(address indexed voter, uint256 proposalId, uint8 support, uint256 weight, string reason)",
];

export const PROOF_REGISTRY_ABI = [
  "function anchorProof(uint256 proposalId, string cid, bytes32 contentHash)",
  "function isAnchored(uint256 proposalId) view returns (bool)",
  "function getProof(uint256 proposalId) view returns (bytes32 contentHash, uint48 timestamp, address submitter, string ipfsCid)",
  "function contentHash(uint256 proposalId) view returns (bytes32)",
  "event ProofAnchored(uint256 indexed proposalId, string cid, bytes32 contentHash, address indexed submitter)",
];

export const FUND_RELEASE_MANAGER_ABI = [
  "function getReleaseRequest(uint256 proposalId) view returns (tuple(uint256 campaignId, uint256 proposalId, address beneficiary, uint256 amount, bytes32 proofHash, address requester, uint48 submittedAt, bool executed))",
  "function validateRelease(uint256 campaignId, uint256 proposalId, uint256 amount, bytes32 proofHash) view returns (bool proofAnchored, bool hashMatches, bool sufficientFunds)",
  "function submitReleaseRequest(uint256 campaignId, uint256 proposalId, address beneficiary, uint256 amount, bytes32 proofHash)",
  "function executeRelease(uint256 proposalId)",
  "function encodeReleaseProposal(uint256 campaignId, uint256 proposalId, address beneficiary, uint256 amount, bytes32 proofHash) view returns (address target, uint256 value, bytes callData)",
  "event ReleaseRequested(uint256 indexed proposalId, uint256 indexed campaignId, address indexed beneficiary, uint256 amount, bytes32 proofHash, address requester)",
  "event ReleaseExecuted(uint256 indexed proposalId, uint256 indexed campaignId, address indexed beneficiary, uint256 amount)",
];

export const REPUTATION_MANAGER_ABI = [
  "function getReputation(address ngo) view returns (uint256)",
  "function getNGOStats(address ngo) view returns (tuple(address wallet, uint256 reputationScore, uint256 completedProjects, uint256 totalRequests))",
  "function ngos(address) view returns (address wallet, uint256 reputationScore, uint256 completedProjects, uint256 totalRequests)",
  "function recordRequest(address ngo)",
  "function recordCompletion(address ngo)",
  "function updateGovernance(address newGovernance)",
  "event RequestRecorded(address indexed ngo, uint256 totalRequests)",
  "event CompletionRecorded(address indexed ngo, uint256 score, uint256 completed, uint256 total)",
];

export const ERC20_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
];

export const CONTRACT_ADDRESSES = {
  donationManager: import.meta.env.VITE_DONATION_MANAGER_ADDRESS ?? "",
  ngoRequestManager: import.meta.env.VITE_NGO_REQUEST_MANAGER_ADDRESS ?? "",
  daoGovernance: import.meta.env.VITE_DAO_GOVERNANCE_ADDRESS ?? "",
  proofRegistry: import.meta.env.VITE_PROOF_REGISTRY_ADDRESS ?? "",
  fundReleaseManager: import.meta.env.VITE_FUND_RELEASE_MANAGER_ADDRESS ?? "",
  reputationManager: import.meta.env.VITE_REPUTATION_MANAGER_ADDRESS ?? "",
};

const ABI_MAP = {
  donationManager: DONATION_MANAGER_ABI,
  ngoRequestManager: NGO_REQUEST_MANAGER_ABI,
  daoGovernance: DAO_GOVERNANCE_ABI,
  proofRegistry: PROOF_REGISTRY_ABI,
  fundReleaseManager: FUND_RELEASE_MANAGER_ABI,
  reputationManager: REPUTATION_MANAGER_ABI,
};

export function getContract(name, signerOrProvider) {
  const address = CONTRACT_ADDRESSES[name];
  if (!address) throw new Error(`No address configured for contract: ${name}`);
  const abi = ABI_MAP[name];
  if (!abi) throw new Error(`No ABI found for contract: ${name}`);
  return new Contract(address, abi, signerOrProvider);
}

export function getERC20(address, signerOrProvider) {
  return new Contract(address, ERC20_ABI, signerOrProvider);
}

export const PROPOSAL_STATES = {
  0: { label: "Pending", color: "text-text-dim", bg: "bg-surface" },
  1: { label: "Active", color: "text-success", bg: "bg-success/10" },
  2: { label: "Canceled", color: "text-ember", bg: "bg-ember/10" },
  3: { label: "Defeated", color: "text-ember", bg: "bg-ember/10" },
  4: { label: "Succeeded", color: "text-cyan", bg: "bg-cyan/10" },
  5: { label: "Queued", color: "text-amber", bg: "bg-amber/10" },
  6: { label: "Expired", color: "text-text-muted", bg: "bg-surface" },
  7: { label: "Executed", color: "text-violet", bg: "bg-violet/10" },
};

export const VOTE_SUPPORT = { Against: 0, For: 1, Abstain: 2 };
