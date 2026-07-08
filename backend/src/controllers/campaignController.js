import { getDonationManager } from "../services/blockchain.js";
import { cacheGet, cacheSet } from "../services/cache.js";
import store from "../store/index.js";
import { NotFoundError } from "../utils/errors.js";
import { formatMatic } from "../utils/helpers.js";

/**
 * GET /campaigns
 * List all campaigns with optional active filter.
 */
async function listCampaigns(req, res, next) {
  try {
    const { page, limit } = req.validatedQuery;
    const { active } = req.query;

    let campaigns = [...store.campaigns.values()];
    if (active !== undefined)
      campaigns = campaigns.filter((c) => c.active === (active === "true"));
    campaigns.sort((a, b) => b.id - a.id);

    const total = campaigns.length;
    const paginated = campaigns.slice((page - 1) * limit, page * limit);

    res.json({
      success: true,
      data: {
        campaigns: paginated.map((c) => ({
          ...c,
          blockNumber: c.blockNumber.toString(),
          totalRaisedFormatted: formatMatic(c.totalRaised),
          totalDisbursedFormatted: formatMatic(c.totalDisbursed),
        })),
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /campaigns/:id
 * Get a single campaign with live on-chain data.
 */
async function getCampaign(req, res, next) {
  try {
    const campaignId = parseInt(req.params.id, 10);
    if (!Number.isInteger(campaignId) || campaignId <= 0) {
      return res.status(400).json({
        success: false,
        error: { code: "BAD_REQUEST", message: "Invalid campaign ID" },
      });
    }

    const cacheKey = `campaign:${campaignId}`;
    const cached = cacheGet(cacheKey);
    if (cached) return res.json({ success: true, data: cached });

    // Try on-chain data first, fall back to in-memory store
    let data;
    try {
      const dm = getDonationManager();
      const [onChain, available] = await Promise.all([
        dm.getCampaign(campaignId),
        dm.availableBalance(campaignId),
      ]);

      if (!onChain.active && Number(onChain.createdAt) === 0) {
        throw new NotFoundError("Campaign not found");
      }

      data = {
        id: campaignId,
        disasterTag: onChain.disasterTag,
        totalRaised: onChain.totalRaised.toString(),
        totalDisbursed: onChain.totalDisbursed.toString(),
        availableBalance: available.toString(),
        active: onChain.active,
        createdAt: Number(onChain.createdAt),
        totalRaisedFormatted: formatMatic(onChain.totalRaised),
        availableFormatted: formatMatic(available),
      };
    } catch {
      // Blockchain unavailable — use store data
      const stored = store.campaigns.get(campaignId);
      if (!stored) throw new NotFoundError("Campaign not found");
      const available =
        BigInt(stored.totalRaised || "0") -
        BigInt(stored.totalDisbursed || "0");
      data = {
        id: campaignId,
        disasterTag: stored.disasterTag,
        totalRaised: stored.totalRaised,
        totalDisbursed: stored.totalDisbursed,
        availableBalance: available.toString(),
        active: stored.active,
        createdAt: stored.createdAt,
        totalRaisedFormatted: formatMatic(stored.totalRaised),
        availableFormatted: formatMatic(available),
      };
    }

    cacheSet(cacheKey, data, 30);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /campaigns/:id/stats
 * Aggregated stats for a campaign from the in-memory store.
 */
async function getCampaignStats(req, res, next) {
  try {
    const campaignId = parseInt(req.params.id, 10);
    if (!Number.isInteger(campaignId) || campaignId <= 0) {
      return res.status(400).json({
        success: false,
        error: { code: "BAD_REQUEST", message: "Invalid campaign ID" },
      });
    }

    const campaignDonations = store.donations.filter(
      (d) => d.campaignId === campaignId,
    );
    const nonAnonymousDonors = new Set(
      campaignDonations.filter((d) => !d.isAnonymous).map((d) => d.donor),
    );
    const releaseCount = store.releases.filter(
      (r) => r.campaignId === campaignId,
    ).length;

    let available;
    try {
      const dm = getDonationManager();
      available = await dm.availableBalance(campaignId);
    } catch {
      const stored = store.campaigns.get(campaignId);
      available = stored
        ? BigInt(stored.totalRaised || "0") -
          BigInt(stored.totalDisbursed || "0")
        : 0n;
    }

    res.json({
      success: true,
      data: {
        campaignId,
        donationCount: campaignDonations.length,
        uniqueDonors: nonAnonymousDonors.size,
        totalProposals: releaseCount,
        availableBalance: available.toString(),
        availableFormatted: formatMatic(available),
      },
    });
  } catch (err) {
    next(err);
  }
}

export { listCampaigns, getCampaign, getCampaignStats };
