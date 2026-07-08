/**
 * seed.js — Populate the in-memory store with realistic demo data.
 *
 * Called on server startup so the frontend has data to display even
 * before any on-chain events are indexed.  Safe to call multiple times
 * (idempotent — skips if data already exists).
 */

import store from "./store/index.js";
import logger from "./utils/logger.js";
import { ethers } from "ethers";

const DEMO_WALLETS = [
  "0x742d35Cc6634C0532925a3b844Bc9e7595f2bD38",
  "0x8ba1f109551bD432803012645Ac136ddd64DBA72",
  "0xAb5801a7D398351b8bE11C439e05C5B3259aeC9B",
  "0x1Db3439a222C519ab44bb1144fC28167b4Fa6EE6",
  "0xBE0eB53F46cd790Cd13851d5EFf43D12404d33E8",
  "0xDA9dfA130Df4dE4673b89022EE50ff26f6EA73Cf",
  "0x3cD751E6b0078Be393132286C442345e68ff0aFf",
  "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2",
];

const DEMO_NGO_WALLETS = [
  "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  "0x28C6c06298d514Db089934071355E5743bf21d60",
];

function randomAddr() {
  return DEMO_WALLETS[Math.floor(Math.random() * DEMO_WALLETS.length)];
}

function randomTxHash() {
  return (
    "0x" +
    [...Array(64)]
      .map(() => Math.floor(Math.random() * 16).toString(16))
      .join("")
  );
}

function daysAgo(n) {
  return new Date(Date.now() - n * 86400000);
}

function hoursAgo(n) {
  return new Date(Date.now() - n * 3600000);
}

export function seedDemoData() {
  if (store.campaigns.size > 0) {
    logger.info("Store already has data, skipping seed");
    return;
  }

  logger.info("Seeding demo data for hackathon presentation...");

  // === CAMPAIGNS ===
  // Tags match the names deployed via scripts/seed-campaigns.js.
  // Amounts start at "0" so the event listener's real on-chain data takes
  // precedence after the first poll (~10 s).
  const campaignDefs = [
    {
      id: 1,
      tag: "Assam Floods Emergency Relief",
      raised: "0",
      disbursed: "0",
      active: true,
      created: daysAgo(14),
    },
    {
      id: 2,
      tag: "West Bengal Cyclone Response",
      raised: "0",
      disbursed: "0",
      active: true,
      created: daysAgo(10),
    },
    {
      id: 3,
      tag: "Bihar Drought Assistance",
      raised: "0",
      disbursed: "0",
      active: true,
      created: daysAgo(7),
    },
    {
      id: 4,
      tag: "Odisha Flood Recovery",
      raised: "0",
      disbursed: "0",
      active: true,
      created: daysAgo(3),
    },
    {
      id: 5,
      tag: "Meghalaya Landslide Aid",
      raised: "0",
      disbursed: "0",
      active: true,
      created: daysAgo(1),
    },
    {
      id: 6,
      tag: "Manipur Earthquake Fund",
      raised: "0",
      disbursed: "0",
      active: true,
      created: hoursAgo(12),
    },
  ];

  for (const def of campaignDefs) {
    store.campaigns.set(def.id, {
      id: def.id,
      disasterTag: def.tag,
      totalRaised: def.raised,
      totalDisbursed: def.disbursed,
      active: def.active,
      createdAt: def.created,
      blockNumber: BigInt(1000 + def.id * 100),
      txHash: randomTxHash(),
    });
  }

  // Proposals, proofs, and releases are NOT seeded — they come from real
  // on-chain events indexed by the event listener.  Only campaign metadata
  // is pre-populated so the UI has content before the first poll.

  // === IDENTITIES ===
  for (const wallet of DEMO_NGO_WALLETS) {
    store.identities.set(wallet.toLowerCase(), {
      id: randomTxHash(),
      didHash: ethers.keccak256(ethers.toUtf8Bytes(`did:ethr:${wallet}`)),
      wallet: wallet.toLowerCase(),
      verified: true,
      registeredAt: daysAgo(30),
      revokedAt: null,
      blockNumber: BigInt(800),
      txHash: randomTxHash(),
    });
  }

  logger.info(
    `Seeded: ${store.campaigns.size} campaigns (amounts will sync from chain), ${store.identities.size} demo identities`,
  );
}
