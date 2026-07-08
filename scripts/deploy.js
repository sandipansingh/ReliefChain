/**
 * deploy.js — Deployment script for ReliefChain.
 *
 * Usage:
 *   npx hardhat run scripts/deploy.js --network amoy      (Polygon Amoy testnet)
 *   npx hardhat run scripts/deploy.js --network hardhat   (local, no node needed)
 *   npx hardhat run scripts/deploy.js --network localhost (local node running)
 *
 * After running, copy the printed addresses into:
 *   backend/.env       (contract address variables + TIMELOCK_CONTROLLER_ADDRESS)
 *   frontend/.env      (VITE_* contract address variables)
 */

const { ethers, network } = require("hardhat");

const PARAMS = {
  // Polygon Amoy testnet — short windows for hackathon testing
  amoy: {
    timelockMinDelay: 60n, // 1 minute
    votingDelay: 0n,
    votingPeriod: 20n, // ~40 seconds
    proposalThreshold: 1n,
    minimumQuorum: 1n,
  },
  // Local networks
  hardhat: {
    timelockMinDelay: 0n,
    votingDelay: 0n,
    votingPeriod: 5n,
    proposalThreshold: 1n,
    minimumQuorum: 1n,
  },
  localhost: {
    timelockMinDelay: 0n,
    votingDelay: 0n,
    votingPeriod: 5n,
    proposalThreshold: 1n,
    minimumQuorum: 1n,
  },
};

async function deployProxy(implName, initData, signer) {
  process.stdout.write(`  Deploying ${implName} implementation...`);
  const ImplFactory = await ethers.getContractFactory(implName, signer);
  const impl = await ImplFactory.deploy();
  await impl.waitForDeployment();
  const implAddr = await impl.getAddress();
  process.stdout.write(` impl at ${implAddr}\n`);

  process.stdout.write(`  Deploying ${implName} proxy...`);
  const ProxyFactory = await ethers.getContractFactory(
    "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol:ERC1967Proxy",
    signer,
  );
  const proxy = await ProxyFactory.deploy(implAddr, initData);
  await proxy.waitForDeployment();
  const proxyAddr = await proxy.getAddress();
  process.stdout.write(` proxy at ${proxyAddr}\n`);

  return ImplFactory.attach(proxyAddr);
}

async function main() {
  const networkName = network.name;
  const params = PARAMS[networkName] ?? PARAMS.amoy; // fall back to amoy params

  const [deployer] = await ethers.getSigners();
  const deployerAddr = await deployer.getAddress();

  // The SSI oracle signs identity attestations. On local networks the deployer
  // doubles as the oracle (convenient for testing). On testnet/mainnet you must
  // supply a separate ORACLE_ADDRESS that you control off-chain.
  const isLocal = networkName === "hardhat" || networkName === "localhost";
  const oracleAddr = isLocal
    ? deployerAddr
    : process.env.ORACLE_ADDRESS ?? deployerAddr;

  const balance = await ethers.provider.getBalance(deployerAddr);

  console.log("\n" + "═".repeat(70));
  console.log("  RELIEFCHAIN — CONTRACT DEPLOYMENT");
  console.log("═".repeat(70));
  console.log(`  Network:    ${networkName}`);
  console.log(`  Deployer:   ${deployerAddr}`);
  console.log(`  Balance:    ${ethers.formatEther(balance)} MATIC`);
  console.log(`  Oracle:     ${oracleAddr}`);
  console.log(`  Parameters: timelockDelay=${params.timelockMinDelay}s,`);
  console.log(`              votingPeriod=${params.votingPeriod} blocks,`);
  console.log(`              quorum=${params.minimumQuorum}`);
  console.log("─".repeat(70));

  if (balance === 0n && !isLocal) {
    console.error("\n[ERROR] Deployer wallet has 0 MATIC. Fund it first.");
    console.error(`  Address: ${deployerAddr}`);
    console.error("  Amoy faucet: https://faucet.polygon.technology");
    process.exit(1);
  }

  console.log("\n[1/7] Deploying TimelockController...");
  const TLC = await ethers.getContractFactory(
    "@openzeppelin/contracts/governance/TimelockController.sol:TimelockController",
    deployer,
  );
  const timelock = await TLC.deploy(
    params.timelockMinDelay,
    [deployerAddr], // proposers — DAOGovernance will be added after deploy
    [deployerAddr], // executors
    deployerAddr, // admin
  );
  await timelock.waitForDeployment();
  const timelockAddr = await timelock.getAddress();
  console.log(`  TimelockController: ${timelockAddr}`);

  console.log("\n[2/7] Deploying NGORequestManager...");
  const NGOFactory = await ethers.getContractFactory(
    "NGORequestManager",
    deployer,
  );
  const ngoInitData = NGOFactory.interface.encodeFunctionData("initialize", [
    oracleAddr,
    timelockAddr,
  ]);
  const ngoManager = await deployProxy(
    "NGORequestManager",
    ngoInitData,
    deployer,
  );
  const ngoAddr = await ngoManager.getAddress();
  console.log(`  NGORequestManager:  ${ngoAddr}`);

  console.log("\n[3/7] Deploying ProofRegistry...");
  const PRFactory = await ethers.getContractFactory("ProofRegistry", deployer);
  const prInitData = PRFactory.interface.encodeFunctionData("initialize", [
    ngoAddr,
    timelockAddr,
  ]);
  const proofRegistry = await deployProxy(
    "ProofRegistry",
    prInitData,
    deployer,
  );
  const proofRegistryAddr = await proofRegistry.getAddress();
  console.log(`  ProofRegistry:      ${proofRegistryAddr}`);

  console.log("\n[4/7] Deploying DonationManager...");
  const DMFactory = await ethers.getContractFactory(
    "DonationManager",
    deployer,
  );
  const dmInitData = DMFactory.interface.encodeFunctionData("initialize", [
    timelockAddr,
    proofRegistryAddr,
  ]);
  const donationManager = await deployProxy(
    "DonationManager",
    dmInitData,
    deployer,
  );
  const donationManagerAddr = await donationManager.getAddress();
  console.log(`  DonationManager:    ${donationManagerAddr}`);

  console.log("\n[5/7] Deploying FundReleaseManager...");
  const FRMFactory = await ethers.getContractFactory(
    "FundReleaseManager",
    deployer,
  );
  const frmInitData = FRMFactory.interface.encodeFunctionData("initialize", [
    donationManagerAddr,
    proofRegistryAddr,
    ngoAddr,
    timelockAddr,
  ]);
  const fundReleaseManager = await deployProxy(
    "FundReleaseManager",
    frmInitData,
    deployer,
  );
  const fundReleaseManagerAddr = await fundReleaseManager.getAddress();
  console.log(`  FundReleaseManager: ${fundReleaseManagerAddr}`);

  console.log("\n[6/7] Deploying DAOGovernance...");
  const DAOFactory = await ethers.getContractFactory("DAOGovernance", deployer);
  const daoGovernance = await DAOFactory.deploy(
    ngoAddr, // IVotes (ERC-5805 — NGORequestManager)
    timelockAddr, // TimelockController
    ngoAddr, // IIdentityGate
    proofRegistryAddr, // IProofRegistry
    params.votingDelay,
    params.votingPeriod,
    params.proposalThreshold,
    params.minimumQuorum,
  );
  await daoGovernance.waitForDeployment();
  const daoAddr = await daoGovernance.getAddress();
  console.log(`  DAOGovernance:      ${daoAddr}`);

  console.log("\n[7/7] Deploying ReputationManager...");
  const RMFactory = await ethers.getContractFactory(
    "ReputationManager",
    deployer,
  );
  const reputationManager = await RMFactory.deploy(timelockAddr);
  await reputationManager.waitForDeployment();
  const reputationManagerAddr = await reputationManager.getAddress();
  console.log(`  ReputationManager:  ${reputationManagerAddr}`);

  console.log("\n[Roles] Wiring TimelockController roles...");
  const PROPOSER_ROLE = await timelock.PROPOSER_ROLE();
  const EXECUTOR_ROLE = await timelock.EXECUTOR_ROLE();
  const CANCELLER_ROLE = await timelock.CANCELLER_ROLE();

  // DAOGovernance must be proposer + executor so it can queue and execute
  await (await timelock.grantRole(PROPOSER_ROLE, daoAddr)).wait();
  console.log(`  Granted PROPOSER to DAOGovernance`);

  await (await timelock.grantRole(EXECUTOR_ROLE, daoAddr)).wait();
  console.log(`  Granted EXECUTOR to DAOGovernance`);

  // Deployer keeps CANCELLER for the safety challenge window
  // (can cancel a malicious queued proposal during timelock delay)
  console.log(`  Deployer retains CANCELLER role (emergency veto)`);

  const balanceAfter = await ethers.provider.getBalance(deployerAddr);
  const gasSpent = ethers.formatEther(balance - balanceAfter);

  console.log("\n" + "═".repeat(70));
  console.log("  DEPLOYMENT COMPLETE");
  console.log("═".repeat(70));
  console.log(`  Gas spent: ~${gasSpent} MATIC`);

  console.log(`
  Copy into backend/.env:
  TIMELOCK_CONTROLLER_ADDRESS=${timelockAddr}
  DONATION_MANAGER_ADDRESS=${donationManagerAddr}
  NGO_REQUEST_MANAGER_ADDRESS=${ngoAddr}
  DAO_GOVERNANCE_ADDRESS=${daoAddr}
  PROOF_REGISTRY_ADDRESS=${proofRegistryAddr}
  FUND_RELEASE_MANAGER_ADDRESS=${fundReleaseManagerAddr}
  REPUTATION_MANAGER_ADDRESS=${reputationManagerAddr}

  Copy into frontend/.env:
  VITE_DONATION_MANAGER_ADDRESS=${donationManagerAddr}
  VITE_NGO_REQUEST_MANAGER_ADDRESS=${ngoAddr}
  VITE_DAO_GOVERNANCE_ADDRESS=${daoAddr}
  VITE_PROOF_REGISTRY_ADDRESS=${proofRegistryAddr}
  VITE_FUND_RELEASE_MANAGER_ADDRESS=${fundReleaseManagerAddr}
  VITE_REPUTATION_MANAGER_ADDRESS=${reputationManagerAddr}
`);

  if (!isLocal) {
    console.log("  Verify on Polygonscan:");
    console.log(`  https://amoy.polygonscan.com/address/${daoAddr}`);
    console.log();
  }
}

main().catch((err) => {
  console.error("\n[ERROR]", err.message ?? err);
  if (err.data) console.error("Revert data:", err.data);
  process.exitCode = 1;
});
