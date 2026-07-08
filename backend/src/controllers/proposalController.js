import {
  getDAOGovernance,
  getFundReleaseManager,
  ProposalState,
} from "../services/blockchain.js";
import store from "../store/index.js";
import { NotFoundError } from "../utils/errors.js";

/**
 * GET /proposals
 * List all indexed proposals with optional state/proposer filter.
 */
async function listProposals(req, res, next) {
  try {
    const { page, limit } = req.validatedQuery;
    const { state, proposer } = req.query;

    let proposals = [...store.proposals.values()];
    if (state) proposals = proposals.filter((p) => p.state === state);
    if (proposer)
      proposals = proposals.filter(
        (p) => p.proposer === proposer.toLowerCase(),
      );
    proposals.sort((a, b) => b.createdAt - a.createdAt);

    const total = proposals.length;
    const paginated = proposals.slice((page - 1) * limit, page * limit);

    res.json({
      success: true,
      data: {
        proposals: paginated.map((p) => ({
          ...p,
          voteStart: p.voteStart.toString(),
          voteEnd: p.voteEnd.toString(),
          blockNumber: p.blockNumber.toString(),
          proof: store.proofs.get(p.id) ?? null,
        })),
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /proposals/:id
 * Get proposal details with live on-chain state.
 */
async function getProposal(req, res, next) {
  try {
    const proposalId = req.params.id;
    const proposal = store.proposals.get(proposalId);

    if (!proposal) throw new NotFoundError("Proposal not found");

    let stateLabel = proposal.state;
    try {
      const gov = getDAOGovernance();
      const onChainState = await gov.state(proposalId);
      stateLabel =
        onChainState !== null ? ProposalState[onChainState] : proposal.state;
      if (stateLabel && stateLabel !== proposal.state) {
        proposal.state = stateLabel;
      }
    } catch {
      // Blockchain unavailable, use stored state
    }

    res.json({
      success: true,
      data: {
        ...proposal,
        state: stateLabel,
        voteStart: proposal.voteStart.toString(),
        voteEnd: proposal.voteEnd.toString(),
        blockNumber: proposal.blockNumber.toString(),
        proof: store.proofs.get(proposalId) ?? null,
        releases: store.releases.filter((r) => r.proposalId === proposalId),
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /proposals/encode-release
 * Encode a fund release proposal calldata (helper for front-end).
 */
async function encodeReleaseProposal(req, res, next) {
  try {
    const { campaignId, proposalId, beneficiary, amount, proofHash } =
      req.validated;
    const frm = getFundReleaseManager();
    const [target, value, callData] = await frm.encodeReleaseProposal(
      campaignId,
      proposalId,
      beneficiary,
      amount,
      proofHash,
    );
    res.json({
      success: true,
      data: { target, value: value.toString(), callData },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /proposals/validate-release
 * Pre-flight check: validates all release preconditions.
 */
async function validateRelease(req, res, next) {
  try {
    const { campaignId, proposalId, amount, proofHash } = req.validated;
    const frm = getFundReleaseManager();
    const [proofAnchored, hashMatches, sufficientFunds] =
      await frm.validateRelease(campaignId, proposalId, amount, proofHash);
    res.json({
      success: true,
      data: {
        proofAnchored,
        hashMatches,
        sufficientFunds,
        ready: proofAnchored && hashMatches && sufficientFunds,
      },
    });
  } catch (err) {
    next(err);
  }
}

export { listProposals, getProposal, encodeReleaseProposal, validateRelease };
