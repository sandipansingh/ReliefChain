import { getDonationManager } from "../services/blockchain.js";
import { cacheGet, cacheSet } from "../services/cache.js";
import store from "../store/index.js";
import { formatMatic } from "../utils/helpers.js";

/**
 * GET /donations
 * List donations with pagination and optional filters.
 */
async function listDonations(req, res, next) {
  try {
    const { page, limit } = req.validatedQuery;
    const { campaignId, donor } = req.query;

    let donations = [...store.donations];
    if (campaignId)
      donations = donations.filter(
        (d) => d.campaignId === parseInt(campaignId, 10),
      );
    if (donor)
      donations = donations.filter((d) => d.donor === donor.toLowerCase());

    donations.sort((a, b) => b.timestamp - a.timestamp);
    const total = donations.length;
    const paginated = donations.slice((page - 1) * limit, page * limit);

    res.json({
      success: true,
      data: {
        donations: paginated.map((d) => ({
          ...d,
          blockNumber: d.blockNumber.toString(),
          amountFormatted: formatMatic(d.amount),
          disasterTag: store.campaigns.get(d.campaignId)?.disasterTag ?? null,
        })),
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /donations/stats
 * Global donation statistics.
 */
async function getDonationStats(_req, res, next) {
  try {
    const cacheKey = "donation:stats";
    const cached = cacheGet(cacheKey);
    if (cached) return res.json({ success: true, data: cached });

    // Try on-chain data first, fall back to in-memory store
    let totalRaised = 0n;
    let totalDisbursed = 0n;
    let campaignCount = store.campaigns.size;

    try {
      const dm = getDonationManager();
      const [totalOnChain, countOnChain] = await Promise.all([
        dm.totalDonations(),
        dm.campaignCount(),
      ]);
      if (totalOnChain > 0n) totalRaised = totalOnChain;
      if (Number(countOnChain) > 0) campaignCount = Number(countOnChain);
    } catch {
      // Blockchain unavailable
    }

    // Always compute from store if on-chain data is empty but store has data
    if (totalRaised === 0n && store.campaigns.size > 0) {
      for (const c of store.campaigns.values()) {
        totalRaised += BigInt(c.totalRaised || "0");
      }
    }
    for (const c of store.campaigns.values()) {
      totalDisbursed += BigInt(c.totalDisbursed || "0");
    }

    const uniqueDonors = new Set(
      store.donations.filter((d) => d.donor).map((d) => d.donor),
    ).size;

    const data = {
      totalRaisedMatic: totalRaised.toString(),
      totalDisbursedMatic: totalDisbursed.toString(),
      totalRaisedFormatted: formatMatic(totalRaised),
      totalDisbursedFormatted: formatMatic(totalDisbursed),
      donationCount: store.donations.length,
      totalTransactions: store.donations.length + store.releases.length,
      uniqueDonors,
      campaignCount,
      activeCampaigns: [...store.campaigns.values()].filter((c) => c.active)
        .length,
      totalReleases: store.releases.length,
    };

    cacheSet(cacheKey, data, 30);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /donations/:txHash
 * Get a single donation by transaction hash.
 */
async function getDonationByTx(req, res, next) {
  try {
    const donation = store.donations.find(
      (d) => d.txHash === req.params.txHash,
    );
    if (!donation) {
      return res
        .status(404)
        .json({ success: false, error: { message: "Donation not found" } });
    }
    res.json({
      success: true,
      data: {
        ...donation,
        blockNumber: donation.blockNumber.toString(),
        amountFormatted: formatMatic(donation.amount),
        disasterTag:
          store.campaigns.get(donation.campaignId)?.disasterTag ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /donations/donor/:address
 * Donation history for a wallet address.
 */
async function getDonorHistory(req, res, next) {
  try {
    const { page, limit } = req.validatedQuery;
    const donor = req.params.address.toLowerCase();

    const filtered = store.donations
      .filter((d) => d.donor === donor)
      .sort((a, b) => b.timestamp - a.timestamp);

    const total = filtered.length;
    const paginated = filtered.slice((page - 1) * limit, page * limit);

    res.json({
      success: true,
      data: {
        donations: paginated.map((d) => ({
          ...d,
          blockNumber: d.blockNumber.toString(),
          amountFormatted: formatMatic(d.amount),
          disasterTag: store.campaigns.get(d.campaignId)?.disasterTag ?? null,
        })),
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (err) {
    next(err);
  }
}

export { listDonations, getDonationStats, getDonationByTx, getDonorHistory };
