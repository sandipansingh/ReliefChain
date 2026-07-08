import { getFundReleaseManager } from "../services/blockchain.js";
import store from "../store/index.js";
import { formatMatic } from "../utils/helpers.js";
import { NotFoundError } from "../utils/errors.js";

/**
 * GET /releases
 * List all fund releases from the in-memory store.
 */
async function listReleases(req, res, next) {
  try {
    const { page, limit } = req.validatedQuery;
    const { campaignId, beneficiary } = req.query;

    let releases = [...store.releases];
    if (campaignId)
      releases = releases.filter(
        (r) => r.campaignId === parseInt(campaignId, 10),
      );
    if (beneficiary)
      releases = releases.filter(
        (r) => r.beneficiary === beneficiary.toLowerCase(),
      );
    releases.sort((a, b) => b.executedAt - a.executedAt);

    const total = releases.length;
    const paginated = releases.slice((page - 1) * limit, page * limit);

    res.json({
      success: true,
      data: {
        releases: paginated.map((r) => ({
          ...r,
          blockNumber: r.blockNumber.toString(),
          amountFormatted: formatMatic(r.amount),
          disasterTag: store.campaigns.get(r.campaignId)?.disasterTag ?? null,
          proposalDescription:
            store.proposals.get(r.proposalId)?.description ?? null,
        })),
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /releases/request/:proposalId
 * Get a release request from on-chain.
 */
async function getReleaseRequest(req, res, next) {
  try {
    const proposalId = req.params.proposalId;

    try {
      const frm = getFundReleaseManager();
      const request = await frm.getReleaseRequest(proposalId);

      if (Number(request.submittedAt) === 0) {
        throw new NotFoundError("Release request not found");
      }

      return res.json({
        success: true,
        data: {
          campaignId: Number(request.campaignId),
          proposalId: request.proposalId.toString(),
          beneficiary: request.beneficiary,
          amount: request.amount.toString(),
          amountFormatted: formatMatic(request.amount),
          proofHash: request.proofHash,
          requester: request.requester,
          submittedAt: Number(request.submittedAt),
          executed: request.executed,
        },
      });
    } catch {
      // Blockchain unavailable - use store
      const release = store.releases.find((r) => r.proposalId === proposalId);
      if (!release) throw new NotFoundError("Release request not found");

      return res.json({
        success: true,
        data: {
          campaignId: release.campaignId,
          proposalId: release.proposalId,
          beneficiary: release.beneficiary,
          amount: release.amount,
          amountFormatted: formatMatic(release.amount),
          executedAt: release.executedAt,
        },
      });
    }
  } catch (err) {
    next(err);
  }
}

export { listReleases, getReleaseRequest };
