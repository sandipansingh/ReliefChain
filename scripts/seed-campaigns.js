/**
 * seed-campaigns.js — Create demo campaigns on-chain via TimelockController.
 *
 * Usage:
 *   npx hardhat run scripts/seed-campaigns.js --network localhost
 *
 * Requires TIMELOCK_CONTROLLER_ADDRESS and DONATION_MANAGER_ADDRESS in .env.
 * Works on localhost because timelockMinDelay=0 (schedule + execute in one tx).
 */

const { ethers } = require("hardhat");
require("dotenv").config();

const CAMPAIGNS = [
  "Assam Floods Emergency Relief",
  "West Bengal Cyclone Response",
  "Bihar Drought Assistance",
  "Odisha Flood Recovery",
  "Meghalaya Landslide Aid",
  "Manipur Earthquake Fund",
];

const TIMELOCK_ABI = [
  "function schedule(address target, uint256 value, bytes calldata data, bytes32 predecessor, bytes32 salt, uint256 delay) external",
  "function execute(address target, uint256 value, bytes calldata data, bytes32 predecessor, bytes32 salt) external payable",
  "function getMinDelay() view returns (uint256)",
  "function isOperation(bytes32 id) view returns (bool)",
  "function isOperationDone(bytes32 id) view returns (bool)",
];

const DM_ABI = [
  "function createCampaign(string calldata disasterTag) external returns (uint256)",
  "function campaignCount() view returns (uint48)",
  "function campaigns(uint256 id) view returns (uint96 totalRaised, uint96 totalDisbursed, bool active, uint48 createdAt, string disasterTag)",
];

async function main() {
  const [deployer] = await ethers.getSigners();
  const deployerAddr = await deployer.getAddress();

  const timelockAddr = process.env.TIMELOCK_CONTROLLER_ADDRESS;
  const dmAddr = process.env.DONATION_MANAGER_ADDRESS;

  if (!timelockAddr || !dmAddr) {
    console.error(
      "Missing TIMELOCK_CONTROLLER_ADDRESS or DONATION_MANAGER_ADDRESS in .env",
    );
    process.exit(1);
  }

  console.log("Deployer:", deployerAddr);
  console.log("Timelock:", timelockAddr);
  console.log("DonationManager:", dmAddr);

  const timelock = new ethers.Contract(timelockAddr, TIMELOCK_ABI, deployer);
  const dm = new ethers.Contract(dmAddr, DM_ABI, deployer);

  const delay = await timelock.getMinDelay();
  console.log("Timelock min delay:", delay.toString(), "seconds\n");

  const existingCount = await dm.campaignCount();
  console.log("Existing campaign count:", existingCount.toString());

  const dmInterface = new ethers.Interface(DM_ABI);

  for (let i = 0; i < CAMPAIGNS.length; i++) {
    const tag = CAMPAIGNS[i];
    const callData = dmInterface.encodeFunctionData("createCampaign", [tag]);
    // Use a unique salt per campaign to avoid duplicate operation IDs
    const salt = ethers.keccak256(ethers.toUtf8Bytes(`campaign-${i}-${tag}`));
    const predecessor = ethers.ZeroHash;

    process.stdout.write(`Creating campaign ${i + 1}: "${tag}"...`);

    try {
      // Schedule
      const scheduleTx = await timelock.schedule(
        dmAddr,
        0n,
        callData,
        predecessor,
        salt,
        delay,
      );
      await scheduleTx.wait();

      // Execute immediately (delay=0 on localhost)
      const executeTx = await timelock.execute(
        dmAddr,
        0n,
        callData,
        predecessor,
        salt,
      );
      const rec = await executeTx.wait();

      // Parse event to get campaign ID
      const eventTopic = dm.interface.getEvent("CampaignCreated").topicHash;
      const log = rec.logs.find((l) => l.topics[0] === eventTopic);
      const campaignId = log ? Number(log.topics[1]) : "?";

      console.log(` campaign #${campaignId} created`);
    } catch (err) {
      console.log(" FAILED:", err.shortMessage ?? err.message);
    }
  }

  const finalCount = await dm.campaignCount();
  console.log("\nFinal campaign count:", finalCount.toString());

  for (let i = 1; i <= Number(finalCount); i++) {
    const c = await dm.campaigns(i);
    console.log(`  #${i} "${c.disasterTag}" active=${c.active}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
