/**
 * Contract ABI fragments — only the functions/events the backend needs.
 * Using human-readable ABI format supported by ethers.js v6.
 */

export const DonationManagerABI = [
  // View functions
  "function campaignCount() view returns (uint48)",
  "function campaigns(uint256) view returns (uint96 totalRaised, uint96 totalDisbursed, bool active, uint48 createdAt, string disasterTag)",
  "function getCampaign(uint256 campaignId) view returns (tuple(uint96 totalRaised, uint96 totalDisbursed, bool active, uint48 createdAt, string disasterTag))",
  "function availableBalance(uint256 campaignId) view returns (uint256)",
  "function totalDonations() view returns (uint256)",
  "function campaignTokenBalances(uint256, address) view returns (uint256)",
  "function allowedTokens(address) view returns (bool)",
  "function proposalExecuted(uint256) view returns (bool)",

  // Write functions
  "function donate(uint256 campaignId, bool isAnonymous) payable",
  "function donateERC20(uint256 campaignId, address token, uint256 amount, bool isAnonymous)",
  "function releaseFunds(uint256 campaignId, uint256 proposalId, address beneficiary, uint256 amount, bytes32 expectedProofHash)",
  "function createCampaign(string disasterTag) returns (uint256 campaignId)",
  "function deactivateCampaign(uint256 campaignId)",
  "function whitelistToken(address token, bool allowed)",

  // Events
  "event CampaignCreated(uint256 indexed campaignId, string disasterTag)",
  "event CampaignDeactivated(uint256 indexed campaignId)",
  "event Donated(uint256 indexed campaignId, address indexed donor, uint256 amount, bool isAnonymous)",
  "event DonatedERC20(uint256 indexed campaignId, address indexed donor, address indexed token, uint256 amount, bool isAnonymous)",
  "event FundsReleased(uint256 indexed campaignId, uint256 indexed proposalId, address indexed beneficiary, uint256 amount)",
  "event TokenWhitelisted(address indexed token, bool allowed)",
];

export const NGORequestManagerABI = [
  // View functions
  "function isVerified(address wallet) view returns (bool)",
  "function didToAddress(bytes32 didHash) view returns (address)",
  "function addressToDid(address) view returns (bytes32)",
  "function totalVerified() view returns (uint256)",
  "function getVotes(address account) view returns (uint256)",
  "function getPastVotes(address account, uint256 timepoint) view returns (uint256)",
  "function getPastTotalSupply(uint256 timepoint) view returns (uint256)",

  // Write functions
  "function register(bytes32 didHash, address wallet, bytes oracleSignature, uint256 nonce, uint256 expiry)",
  "function revoke(address wallet)",

  // Events
  "event IdentityRegistered(bytes32 indexed didHash, address indexed wallet)",
  "event IdentityRevoked(bytes32 indexed didHash, address indexed wallet)",
];

export const DAOGovernanceABI = [
  // View functions
  "function state(uint256 proposalId) view returns (uint8)",
  "function proposalThreshold() view returns (uint256)",
  "function votingDelay() view returns (uint256)",
  "function votingPeriod() view returns (uint256)",
  "function quorum(uint256 timepoint) view returns (uint256)",
  "function proposalSnapshot(uint256 proposalId) view returns (uint256)",
  "function proposalDeadline(uint256 proposalId) view returns (uint256)",
  "function proposalProposer(uint256 proposalId) view returns (address)",
  "function hasVoted(uint256 proposalId, address account) view returns (bool)",
  "function hashProposal(address[] targets, uint256[] values, bytes[] calldatas, bytes32 descriptionHash) view returns (uint256)",

  // Write functions
  "function propose(address[] targets, uint256[] values, bytes[] calldatas, string description) returns (uint256)",
  "function castVote(uint256 proposalId, uint8 support) returns (uint256)",
  "function castVoteWithReason(uint256 proposalId, uint8 support, string reason) returns (uint256)",
  "function queue(address[] targets, uint256[] values, bytes[] calldatas, bytes32 descriptionHash) returns (uint256)",
  "function execute(address[] targets, uint256[] values, bytes[] calldatas, bytes32 descriptionHash) returns (uint256)",

  // Events
  "event ProposalCreated(uint256 proposalId, address proposer, address[] targets, uint256[] values, string[] signatures, bytes[] calldatas, uint256 voteStart, uint256 voteEnd, string description)",
  "event ProposalQueued(uint256 proposalId, uint256 etaSeconds)",
  "event ProposalExecuted(uint256 proposalId)",
  "event ProposalCanceled(uint256 proposalId)",
  "event VoteCast(address indexed voter, uint256 proposalId, uint8 support, uint256 weight, string reason)",
];

export const ProofRegistryABI = [
  // View functions
  "function isAnchored(uint256 proposalId) view returns (bool)",
  "function getProof(uint256 proposalId) view returns (tuple(bytes32 contentHash, uint48 timestamp, address submitter, string ipfsCid))",
  "function contentHash(uint256 proposalId) view returns (bytes32)",

  // Write functions
  "function anchorProof(uint256 proposalId, string cid, bytes32 contentHash)",

  // Events
  "event ProofAnchored(uint256 indexed proposalId, string cid, bytes32 contentHash, address indexed submitter)",
];

export const FundReleaseManagerABI = [
  // View functions
  "function getReleaseRequest(uint256 proposalId) view returns (tuple(uint256 campaignId, uint256 proposalId, address beneficiary, uint256 amount, bytes32 proofHash, address requester, uint48 submittedAt, bool executed))",
  "function validateRelease(uint256 campaignId, uint256 proposalId, uint256 amount, bytes32 proofHash) view returns (bool proofAnchored, bool hashMatches, bool sufficientFunds)",

  // Write functions
  "function submitReleaseRequest(uint256 campaignId, uint256 proposalId, address beneficiary, uint256 amount, bytes32 proofHash)",
  "function executeRelease(uint256 proposalId)",
  "function encodeReleaseProposal(uint256 campaignId, uint256 proposalId, address beneficiary, uint256 amount, bytes32 proofHash) view returns (address target, uint256 value, bytes callData)",

  // Events
  "event ReleaseRequested(uint256 indexed proposalId, uint256 indexed campaignId, address indexed beneficiary, uint256 amount, bytes32 proofHash, address requester)",
  "event ReleaseExecuted(uint256 indexed proposalId, uint256 indexed campaignId, address indexed beneficiary, uint256 amount)",
];

export const ReputationManagerABI = [
  "function getReputation(address ngo) view returns (uint256)",
  "function getNGOStats(address ngo) view returns (tuple(address wallet, uint256 reputationScore, uint256 completedProjects, uint256 totalRequests))",
  "function ngos(address) view returns (address wallet, uint256 reputationScore, uint256 completedProjects, uint256 totalRequests)",
  "function recordRequest(address ngo)",
  "function recordCompletion(address ngo)",
  "function updateGovernance(address newGovernance)",
  "event RequestRecorded(address indexed ngo, uint256 totalRequests)",
  "event CompletionRecorded(address indexed ngo, uint256 score, uint256 completed, uint256 total)",
];
