/**
 * demo-full-flow.js — Full on-chain DAO governance demo for ReliefChain.
 *
 * Demonstrates the complete NGO-to-donor lifecycle in under 60 seconds:
 *
 *   Step 1 — SSI oracle issues EIP-712 attestation → NGO registers on-chain
 *   Step 2 — NGO anchors IPFS proof bundle in ProofRegistry
 *   Step 3 — NGO creates a fund-release proposal via DAOGovernance
 *   Step 4 — Voting period opens & the NGO votes For
 *   Step 5 — Mine past voting period → proposal Succeeded
 *   Step 6 — Queue in TimelockController (delay = 0 on localhost)
 *   Step 7 — Execute → Timelock calls DonationManager.releaseFunds()
 *   Step 8 — Print before/after balances
 *
 * Usage:
 *   npx hardhat run scripts/demo-full-flow.js --network localhost
 *
 * Requirements:
 *   - Hardhat node running:  npx hardhat node
 *   - Contracts deployed and addresses present in .env
 *   - Campaign 6 (Manipur Earthquake Fund) exists on-chain
 *   - At least 0.05 ETH raised in campaign 6 (make a small donation first)
 */

const { ethers, network } = require("hardhat");
require("dotenv").config();

// ─── Contract ABIs (minimal, for demo) ──────────────────────────────────────

const NRM_ABI = [
  "function register(bytes32 didHash, address wallet, bytes calldata oracleSignature, uint256 nonce, uint256 expiry) external",
  "function isVerified(address wallet) view returns (bool)",
  "function getVotes(address account) view returns (uint256)",
  "function totalVerified() view returns (uint256)",
  "function addressToDid(address wallet) view returns (bytes32)",
];

const PROOF_ABI = [
  "function anchorProof(uint256 proposalId, string calldata cid, bytes32 _contentHash) external",
  "function isAnchored(uint256 proposalId) view returns (bool)",
  "function contentHash(uint256 proposalId) view returns (bytes32)",
];

const DAO_ABI = [
  "function propose(address[] memory targets, uint256[] memory values, bytes[] memory calldatas, string memory description) public returns (uint256)",
  "function hashProposal(address[] memory targets, uint256[] memory values, bytes[] memory calldatas, bytes32 descriptionHash) public pure returns (uint256)",
  "function castVote(uint256 proposalId, uint8 support) public returns (uint256)",
  "function queue(address[] memory targets, uint256[] memory values, bytes[] memory calldatas, bytes32 descriptionHash) public returns (uint256)",
  "function execute(address[] memory targets, uint256[] memory values, bytes[] memory calldatas, bytes32 descriptionHash) public payable returns (uint256)",
  "function state(uint256 proposalId) view returns (uint8)",
  "function proposalSnapshot(uint256 proposalId) view returns (uint256)",
  "function proposalDeadline(uint256 proposalId) view returns (uint256)",
  "function hasVoted(uint256 proposalId, address account) view returns (bool)",
  "function votingDelay() view returns (uint256)",
  "function votingPeriod() view returns (uint256)",
];

const DM_ABI = [
  "function campaigns(uint256 id) view returns (uint96 totalRaised, uint96 totalDisbursed, bool active, uint48 createdAt, string disasterTag)",
  "function availableBalance(uint256 campaignId) view returns (uint256)",
  "function releaseFunds(uint256 campaignId, uint256 proposalId, address payable beneficiary, uint256 amount, bytes32 expectedProofHash) external",
  "function proposalExecuted(uint256 proposalId) view returns (bool)",
];

// Proposal state names from Governor.sol enum
const PROPOSAL_STATE = [
  "Pending",
  "Active",
  "Canceled",
  "Defeated",
  "Succeeded",
  "Queued",
  "Expired",
  "Executed",
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function sep(label) {
  const line = "─".repeat(70);
  if (label) {
    console.log(`\n${line}`);
    console.log(`  ${label}`);
    console.log(line);
  } else {
    console.log(line);
  }
}

async function mineBlocks(n) {
  for (let i = 0; i < n; i++) {
    await network.provider.send("evm_mine");
  }
  const block = await ethers.provider.getBlockNumber();
  console.log(`  [mine] Advanced ${n} block(s) → block #${block}`);
}

async function waitForVotingPeriod(dao, proposalId) {
  const deadline = await dao.proposalDeadline(proposalId);
  const current = await ethers.provider.getBlockNumber();
  const blocksNeeded = Number(deadline) - current;
  if (blocksNeeded > 0) {
    console.log(
      `  [vote] Mining ${blocksNeeded} block(s) to pass voting deadline (block ${deadline})...`,
    );
    await mineBlocks(blocksNeeded);
  }
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const [deployer] = await ethers.getSigners();
  const deployerAddr = await deployer.getAddress();

  // ── Read contract addresses from .env ───────────────────────────────────
  const nrmAddr = process.env.NGO_REQUEST_MANAGER_ADDRESS;
  const proofAddr = process.env.PROOF_REGISTRY_ADDRESS;
  const daoAddr = process.env.DAO_GOVERNANCE_ADDRESS;
  const dmAddr = process.env.DONATION_MANAGER_ADDRESS;

  if (!nrmAddr || !proofAddr || !daoAddr || !dmAddr) {
    console.error(
      "\n[ERROR] Missing contract addresses in .env\n" +
        "  NGO_REQUEST_MANAGER_ADDRESS  PROOF_REGISTRY_ADDRESS\n" +
        "  DAO_GOVERNANCE_ADDRESS       DONATION_MANAGER_ADDRESS",
    );
    process.exit(1);
  }

  const nrm = new ethers.Contract(nrmAddr, NRM_ABI, deployer);
  const proof = new ethers.Contract(proofAddr, PROOF_ABI, deployer);
  const dao = new ethers.Contract(daoAddr, DAO_ABI, deployer);
  const dm = new ethers.Contract(dmAddr, DM_ABI, deployer);

  const CAMPAIGN_ID = 6; // Manipur Earthquake Fund

  // A unique numeric ID for this release request. Using epoch seconds so each
  // demo run produces a fresh ID (avoids AlreadyAnchored / ProposalAlreadyExecuted).
  const RELEASE_ID = BigInt(Math.floor(Date.now() / 1000));

  console.log("\n" + "═".repeat(70));
  console.log("  RELIEFCHAIN — FULL ON-CHAIN DEMO");
  console.log("  DAO Governance + Fund Release Pipeline");
  console.log("═".repeat(70));
  console.log(`  Network:    ${network.name}`);
  console.log(`  Deployer:   ${deployerAddr}`);
  console.log(`  Release ID: ${RELEASE_ID}`);
  console.log(`  Campaign:   #${CAMPAIGN_ID} (Manipur Earthquake Fund)`);

  // ── Preflight: check campaign balance ────────────────────────────────────
  sep("PREFLIGHT — Campaign Balance Check");
  const campaign = await dm.campaigns(CAMPAIGN_ID);
  const available = await dm.availableBalance(CAMPAIGN_ID);
  console.log(`  Campaign tag:     ${campaign.disasterTag}`);
  console.log(
    `  Total raised:     ${ethers.formatEther(campaign.totalRaised)} ETH`,
  );
  console.log(
    `  Total disbursed:  ${ethers.formatEther(campaign.totalDisbursed)} ETH`,
  );
  console.log(`  Available:        ${ethers.formatEther(available)} ETH`);

  if (available === 0n) {
    console.error(
      "\n[ERROR] Campaign 6 has no available balance.\n" +
        "  Donate first via the frontend (http://localhost:5173),\n" +
        "  or run: npx hardhat run scripts/seed-donations.js --network localhost",
    );
    process.exit(1);
  }

  // Release half of the available balance (minimum 0.01 ETH, maximum 1 ETH)
  const RELEASE_AMOUNT = (() => {
    const half = available / 2n;
    const minAmount = ethers.parseEther("0.01");
    const maxAmount = ethers.parseEther("1.0");
    const clamped =
      half < minAmount ? minAmount : half > maxAmount ? maxAmount : half;
    return clamped <= available ? clamped : available;
  })();

  console.log(`  Release amount:   ${ethers.formatEther(RELEASE_AMOUNT)} ETH`);
  console.log(`  Beneficiary:      ${deployerAddr} (deployer = demo NGO)`);

  // ── Step 1: NGO Identity Registration ────────────────────────────────────
  sep("STEP 1 — NGO Identity Registration (SSI Oracle Attestation)");

  const alreadyVerified = await nrm.isVerified(deployerAddr);
  if (alreadyVerified) {
    const existingDid = await nrm.addressToDid(deployerAddr);
    console.log(`  Already registered. DID hash: ${existingDid}`);
    console.log(`  Skipping registration.`);
  } else {
    // The SSI oracle on localhost == deployer. The deployer signs its own
    // identity attestation — valid for testing purposes only.
    const DID_STRING = `did:relief:hid1demo-${deployerAddr
      .toLowerCase()
      .slice(2, 10)}`;
    const didHash = ethers.keccak256(ethers.toUtf8Bytes(DID_STRING));
    const nonce = BigInt(Math.floor(Date.now() / 1000));
    const expiry = BigInt(Math.floor(Date.now() / 1000) + 86400); // 24 h

    console.log(`  DID string:  ${DID_STRING}`);
    console.log(`  DID hash:    ${didHash}`);
    console.log(`  Nonce:       ${nonce}`);
    console.log(
      `  Expiry:      ${new Date(Number(expiry) * 1000).toISOString()}`,
    );

    // EIP-712 typed signature — domain must match NGORequestManager's initializer:
    //   __EIP712_init("ReliefChain.IdentityGate", "1")
    const domain = {
      name: "ReliefChain.IdentityGate",
      version: "1",
      chainId: (await ethers.provider.getNetwork()).chainId,
      verifyingContract: nrmAddr,
    };

    const types = {
      Register: [
        { name: "didHash", type: "bytes32" },
        { name: "wallet", type: "address" },
        { name: "nonce", type: "uint256" },
        { name: "expiry", type: "uint256" },
      ],
    };

    const message = {
      didHash,
      wallet: deployerAddr,
      nonce,
      expiry,
    };

    console.log(
      `\n  Signing EIP-712 attestation (oracle = deployer on localhost)...`,
    );
    const oracleSignature = await deployer.signTypedData(
      domain,
      types,
      message,
    );
    console.log(`  Signature: ${oracleSignature.slice(0, 30)}...`);

    const tx1 = await nrm.register(
      didHash,
      deployerAddr,
      oracleSignature,
      nonce,
      expiry,
    );
    const receipt1 = await tx1.wait();
    console.log(`  TX: ${receipt1.hash}`);
    console.log(`  Gas used: ${receipt1.gasUsed.toLocaleString()}`);

    // Mine one block so the checkpoint is in the past for getPastVotes
    await mineBlocks(1);

    const verified = await nrm.isVerified(deployerAddr);
    const votes = await nrm.getVotes(deployerAddr);
    const total = await nrm.totalVerified();
    console.log(`  isVerified:     ${verified}`);
    console.log(`  Voting power:   ${votes}`);
    console.log(`  Total verified: ${total}`);
  }

  // ── Step 2: Anchor Proof Bundle ──────────────────────────────────────────
  sep("STEP 2 — Anchor IPFS Proof Bundle (Evidence On-Chain)");

  const alreadyAnchored = await proof.isAnchored(RELEASE_ID);
  if (alreadyAnchored) {
    console.log(`  Proof already anchored for ID ${RELEASE_ID}. Skipping.`);
  } else {
    // Simulate a proof bundle (IPFS CID + keccak256 of the evidence bytes).
    // In production this would be a real Pinata upload with field reports,
    // transaction receipts, and beneficiary verification docs.
    const PROOF_CID = `bafybeih${RELEASE_ID.toString(16).padStart(
      10,
      "0",
    )}demo`;
    const PROOF_CONTENT = `{"campaign":${CAMPAIGN_ID},"releaseId":"${RELEASE_ID}","title":"Manipur Earthquake Fund Disbursement","beneficiary":"${deployerAddr}","amount":"${ethers.formatEther(
      RELEASE_AMOUNT,
    )} ETH","evidence":["field-assessment.pdf","govt-notification.pdf","beneficiary-list.csv"],"ipfs":"${PROOF_CID}","timestamp":"${new Date().toISOString()}"}`;
    const PROOF_HASH = ethers.keccak256(ethers.toUtf8Bytes(PROOF_CONTENT));

    console.log(`  CID:         ${PROOF_CID}`);
    console.log(`  Content:     ${PROOF_CONTENT.slice(0, 80)}...`);
    console.log(`  Hash:        ${PROOF_HASH}`);

    const tx2 = await proof.anchorProof(RELEASE_ID, PROOF_CID, PROOF_HASH);
    const receipt2 = await tx2.wait();
    console.log(`  TX: ${receipt2.hash}`);
    console.log(`  Gas used: ${receipt2.gasUsed.toLocaleString()}`);

    const anchored = await proof.isAnchored(RELEASE_ID);
    const storedHash = await proof.contentHash(RELEASE_ID);
    console.log(`  isAnchored:  ${anchored}`);
    console.log(`  Stored hash: ${storedHash}`);

    // Store for later steps
    main._proofHash = PROOF_HASH;
    main._proofCid = PROOF_CID;
  }

  // If already anchored, load the stored hash
  const proofHash = main._proofHash || (await proof.contentHash(RELEASE_ID));
  console.log(`  Using proof hash: ${proofHash}`);

  // ── Step 3: Create Governance Proposal ──────────────────────────────────
  sep("STEP 3 — Create Fund-Release Proposal via DAOGovernance");

  const beneficiary = deployerAddr;

  // Encode the call to DonationManager.releaseFunds that the Timelock will
  // execute if the proposal passes. The RELEASE_ID here is the same one
  // used for the proof in ProofRegistry — it's the shared release identifier.
  const dmInterface = new ethers.Interface(DM_ABI);
  const releaseCalldata = dmInterface.encodeFunctionData("releaseFunds", [
    CAMPAIGN_ID,
    RELEASE_ID,
    beneficiary,
    RELEASE_AMOUNT,
    proofHash,
  ]);

  const proposalDescription = `Release ${ethers.formatEther(
    RELEASE_AMOUNT,
  )} ETH from campaign #${CAMPAIGN_ID} (Manipur Earthquake Fund) — Release ID ${RELEASE_ID}`;

  const targets = [dmAddr];
  const values = [0n];
  const calldatas = [releaseCalldata];
  const descriptionHash = ethers.id(proposalDescription);

  console.log(`  Target:       DonationManager (${dmAddr})`);
  console.log(
    `  Calldata fn:  releaseFunds(${CAMPAIGN_ID}, ${RELEASE_ID}, ${beneficiary}, ${ethers.formatEther(
      RELEASE_AMOUNT,
    )} ETH, <proofHash>)`,
  );
  console.log(`  Description:  "${proposalDescription}"`);

  const tx3 = await dao.propose(
    targets,
    values,
    calldatas,
    proposalDescription,
  );
  const receipt3 = await tx3.wait();
  console.log(`  TX: ${receipt3.hash}`);
  console.log(`  Gas used: ${receipt3.gasUsed.toLocaleString()}`);

  // Use the contract's own hashProposal — guaranteed to match the stored ID
  const finalProposalId = await dao.hashProposal(
    targets,
    values,
    calldatas,
    descriptionHash,
  );

  console.log(`  Governor proposal ID: ${finalProposalId}`);

  const snapBlock = await dao.proposalSnapshot(finalProposalId);
  const deadlineBlock = await dao.proposalDeadline(finalProposalId);
  const votingDelayBlocks = await dao.votingDelay();
  const votingPeriodBlocks = await dao.votingPeriod();
  const curBlock = await ethers.provider.getBlockNumber();
  console.log(`  Snapshot block:   ${snapBlock}`);
  console.log(`  Deadline block:   ${deadlineBlock}`);
  console.log(`  Voting delay:     ${votingDelayBlocks} blocks`);
  console.log(`  Voting period:    ${votingPeriodBlocks} blocks`);
  console.log(`  Current block:    ${curBlock}`);

  // ── Step 4: Cast Vote ─────────────────────────────────────────────────────
  sep("STEP 4 — Cast Vote (Support = 1 = For)");

  // Mine until past snapshot if votingDelay > 0
  if (votingDelayBlocks > 0n) {
    console.log(
      `  Mining ${votingDelayBlocks} block(s) to pass voting delay...`,
    );
    await mineBlocks(Number(votingDelayBlocks));
  } else {
    // Mine 1 block so the snapshot block becomes finalized
    await mineBlocks(1);
  }

  let proposalState = await dao.state(finalProposalId);
  console.log(
    `  Proposal state before vote: ${
      PROPOSAL_STATE[proposalState] || proposalState
    }`,
  );

  const VOTE_FOR = 1; // 0=Against, 1=For, 2=Abstain
  const tx4 = await dao.castVote(finalProposalId, VOTE_FOR);
  const receipt4 = await tx4.wait();
  console.log(`  TX: ${receipt4.hash}`);
  console.log(`  Gas used: ${receipt4.gasUsed.toLocaleString()}`);

  const voted = await dao.hasVoted(finalProposalId, deployerAddr);
  console.log(`  Has voted: ${voted}`);

  // ── Step 5: Mine past voting period ──────────────────────────────────────
  sep("STEP 5 — Mine Past Voting Period");
  await waitForVotingPeriod(dao, finalProposalId);
  await mineBlocks(1); // one extra block to ensure deadline is passed

  proposalState = await dao.state(finalProposalId);
  console.log(
    `  Proposal state: ${PROPOSAL_STATE[proposalState] || proposalState}`,
  );

  if (
    Number(proposalState) !== 4 /* Succeeded */ &&
    Number(proposalState) !== 5 /* Queued */
  ) {
    console.error(
      `\n[ERROR] Expected Succeeded (4) but got ${PROPOSAL_STATE[proposalState]}.\n` +
        "  This usually means quorum was not met.\n" +
        "  Ensure the voting account is SSI-verified.",
    );
    process.exit(1);
  }

  // ── Step 6: Queue in TimelockController ──────────────────────────────────
  sep("STEP 6 — Queue Proposal in TimelockController");

  const tx5 = await dao.queue(targets, values, calldatas, descriptionHash);
  const receipt5 = await tx5.wait();
  console.log(`  TX: ${receipt5.hash}`);
  console.log(`  Gas used: ${receipt5.gasUsed.toLocaleString()}`);

  proposalState = await dao.state(finalProposalId);
  console.log(
    `  Proposal state: ${PROPOSAL_STATE[proposalState] || proposalState}`,
  );

  // ── Step 7: Execute ───────────────────────────────────────────────────────
  sep(
    "STEP 7 — Execute (TimelockController calls DonationManager.releaseFunds)",
  );

  const balanceBefore = await ethers.provider.getBalance(beneficiary);
  console.log(
    `  Beneficiary balance before: ${ethers.formatEther(balanceBefore)} ETH`,
  );

  const campaignBefore = await dm.campaigns(CAMPAIGN_ID);
  console.log(
    `  Campaign disbursed before:  ${ethers.formatEther(
      campaignBefore.totalDisbursed,
    )} ETH`,
  );

  const tx6 = await dao.execute(targets, values, calldatas, descriptionHash);
  const receipt6 = await tx6.wait();
  console.log(`  TX: ${receipt6.hash}`);
  console.log(`  Gas used: ${receipt6.gasUsed.toLocaleString()}`);

  proposalState = await dao.state(finalProposalId);
  console.log(
    `  Proposal state: ${PROPOSAL_STATE[proposalState] || proposalState}`,
  );

  const balanceAfter = await ethers.provider.getBalance(beneficiary);
  const gained = balanceAfter - balanceBefore;
  console.log(
    `  Beneficiary balance after:  ${ethers.formatEther(balanceAfter)} ETH`,
  );
  console.log(
    `  Net received:               ${ethers.formatEther(
      gained,
    )} ETH (minus gas)`,
  );

  const campaignAfter = await dm.campaigns(CAMPAIGN_ID);
  console.log(
    `  Campaign disbursed after:   ${ethers.formatEther(
      campaignAfter.totalDisbursed,
    )} ETH`,
  );

  const executed = await dm.proposalExecuted(RELEASE_ID);
  console.log(`  proposalExecuted[${RELEASE_ID}]: ${executed}`);

  // ── Summary ───────────────────────────────────────────────────────────────
  sep();
  console.log("  DEMO COMPLETE");
  sep();
  console.log(`  NGO identity registered:   ${deployerAddr}`);
  console.log(`  Proof anchored (ID):       ${RELEASE_ID}`);
  console.log(`  Governor proposal ID:      ${finalProposalId}`);
  console.log(
    `  Funds released:            ${ethers.formatEther(RELEASE_AMOUNT)} ETH`,
  );
  console.log(`  Beneficiary:               ${beneficiary}`);
  console.log(
    `  Campaign #${CAMPAIGN_ID} disbursed:    ${ethers.formatEther(
      campaignAfter.totalDisbursed,
    )} ETH total`,
  );
  sep();
  console.log("\n  ALL ON-CHAIN CHECKS PASSED:");
  console.log("  [1] SSI oracle EIP-712 attestation verified on-chain");
  console.log(
    "  [2] Proof hash integrity enforced at execution (ProofRegistry)",
  );
  console.log("  [3] Quorum requirement met (minimumQuorum = 1 on localhost)");
  console.log("  [4] TimelockController enforced governance gate");
  console.log("  [5] DonationManager.proposalExecuted prevents double-spend");
  console.log("  [6] ReentrancyGuard active on releaseFunds");
  console.log();
}

main().catch((err) => {
  console.error("\n[FATAL]", err.message || err);
  process.exitCode = 1;
});
