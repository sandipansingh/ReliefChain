import { ethers } from "ethers";
import {
  getNGORequestManager,
  getReputationManager,
} from "../services/blockchain.js";
import store from "../store/index.js";
import { NotFoundError, BadRequestError } from "../utils/errors.js";

/**
 * GET /identity/:address
 * Check if a wallet is SSI-verified. Combines on-chain state with indexed data.
 */
async function checkIdentity(req, res, next) {
  try {
    const address = req.params.address;
    if (!ethers.isAddress(address))
      throw new BadRequestError("Invalid Ethereum address");

    const identity = store.identities.get(address.toLowerCase());

    let isVerified = identity?.verified ?? false;
    let didHash = identity?.didHash ?? null;
    let votingPower = 0;
    let ngoStats = null;

    try {
      const nrm = getNGORequestManager();
      const rm = getReputationManager();
      const [onChainVerified, onChainDid, votes, stats] = await Promise.all([
        nrm.isVerified(address),
        nrm.addressToDid(address),
        nrm.getVotes(address),
        rm.getNGOStats(address).catch(() => null),
      ]);
      isVerified = onChainVerified;
      didHash = onChainDid === "0x" + "0".repeat(64) ? null : onChainDid;
      votingPower = Number(votes);
      ngoStats = stats;
    } catch {
      // Blockchain unavailable, use store data
    }

    res.json({
      success: true,
      data: {
        address,
        isVerified,
        didHash,
        votingPower,
        registeredAt: identity?.registeredAt ?? null,
        revokedAt: identity?.revokedAt ?? null,
        reputation: ngoStats
          ? {
              score: Number(ngoStats.reputationScore),
              completedProjects: Number(ngoStats.completedProjects),
              totalRequests: Number(ngoStats.totalRequests),
            }
          : null,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /identity/stats
 * Total verified identity count.
 */
async function getIdentityStats(_req, res, next) {
  try {
    let totalVerified;
    try {
      const nrm = getNGORequestManager();
      totalVerified = Number(await nrm.totalVerified());
    } catch {
      totalVerified = [...store.identities.values()].filter(
        (i) => i.verified,
      ).length;
    }
    const totalIndexed = [...store.identities.values()].filter(
      (i) => i.verified,
    ).length;

    res.json({
      success: true,
      data: { totalVerified, totalIndexed },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /identity
 * List all indexed identities.
 */
async function listIdentities(req, res, next) {
  try {
    const { page, limit } = req.validatedQuery;
    const { verified } = req.query;

    let identities = [...store.identities.values()];
    if (verified !== undefined)
      identities = identities.filter(
        (i) => i.verified === (verified === "true"),
      );
    identities.sort((a, b) => b.registeredAt - a.registeredAt);

    const total = identities.length;
    const paginated = identities.slice((page - 1) * limit, page * limit);

    res.json({
      success: true,
      data: {
        identities: paginated.map((i) => ({
          ...i,
          blockNumber: i.blockNumber.toString(),
        })),
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (err) {
    next(err);
  }
}

export { checkIdentity, getIdentityStats, listIdentities };
