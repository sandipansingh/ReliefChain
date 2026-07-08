import dotenv from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, "../../.env") });

export default {
  env: process.env.NODE_ENV || "development",
  port: parseInt(process.env.PORT, 10) || 4000,
  blockchain: {
    rpcUrl: process.env.RPC_URL || "http://127.0.0.1:8545",
    chainId: parseInt(process.env.CHAIN_ID, 10) || 31337,
    relayPrivateKey: process.env.RELAY_PRIVATE_KEY,
  },
  contracts: {
    donationManager: process.env.DONATION_MANAGER_ADDRESS || "",
    ngoRequestManager: process.env.NGO_REQUEST_MANAGER_ADDRESS || "",
    daoGovernance: process.env.DAO_GOVERNANCE_ADDRESS || "",
    proofRegistry: process.env.PROOF_REGISTRY_ADDRESS || "",
    fundReleaseManager: process.env.FUND_RELEASE_MANAGER_ADDRESS || "",
    timelockController: process.env.TIMELOCK_CONTROLLER_ADDRESS || "",
    reputationManager: process.env.REPUTATION_MANAGER_ADDRESS || "",
  },
  ipfs: {
    pinataJwt: process.env.PINATA_JWT || "",
    pinataGateway: process.env.PINATA_GATEWAY || "",
  },
  cors: { origin: process.env.CORS_ORIGIN || "http://localhost:5173" },
  jwt: {
    secret:
      process.env.JWT_SECRET || "reliefchain-dev-secret-change-in-production",
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  },
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 200,
  },
};
