import { getProofRegistry } from "../services/blockchain.js";
import {
  uploadFile,
  uploadProofBundle,
  fetchFromIPFS,
} from "../services/ipfs.js";
import { verifyProofIntegrity } from "../services/proofVerification.js";
import store from "../store/index.js";
import { NotFoundError, BadRequestError } from "../utils/errors.js";
import { ethers } from "ethers";

/**
 * POST /proofs/upload
 * Upload a proof file to IPFS. Returns CID and content hash.
 * Requires auth (wallet must be SSI-verified).
 */
async function uploadProofFile(req, res, next) {
  try {
    if (!req.file) throw new BadRequestError("No file provided");

    const { proposalId, campaignId } = req.body;
    const result = await uploadFile(
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype,
      {
        proposalId: proposalId || "",
        campaignId: campaignId || "",
        uploader: req.wallet,
      },
    );

    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /proofs/upload-bundle
 * Upload a JSON proof bundle to IPFS.
 */
async function uploadBundle(req, res, next) {
  try {
    const { proposalId, evidence, metadata } = req.validated;

    const bundle = {
      version: "1.0",
      proposalId,
      evidence,
      metadata: {
        ...metadata,
        submitter: req.wallet,
        submittedAt: new Date().toISOString(),
      },
    };

    const result = await uploadProofBundle(bundle, { proposalId });
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /proofs/:proposalId
 * Get proof data for a proposal: on-chain state + indexed metadata.
 */
async function getProof(req, res, next) {
  try {
    const proposalId = req.params.proposalId;
    const indexed = store.proofs.get(proposalId);

    // Try on-chain first, fall back to store
    try {
      const pr = getProofRegistry();
      const isAnchored = await pr.isAnchored(proposalId);

      if (!isAnchored && !indexed)
        throw new NotFoundError("No proof anchored for this proposal");

      if (isAnchored) {
        const onChainProof = await pr.getProof(proposalId);
        return res.json({
          success: true,
          data: {
            proposalId,
            ipfsCid: onChainProof.ipfsCid,
            contentHash: onChainProof.contentHash,
            submitter: onChainProof.submitter,
            timestamp: Number(onChainProof.timestamp),
            anchoredAt: indexed?.anchoredAt ?? null,
            blockNumber: indexed?.blockNumber?.toString() ?? null,
          },
        });
      }
    } catch {
      // Blockchain unavailable
    }

    if (!indexed)
      throw new NotFoundError("No proof anchored for this proposal");

    res.json({
      success: true,
      data: {
        proposalId,
        ipfsCid: indexed.ipfsCid,
        contentHash: indexed.contentHash,
        submitter: indexed.submitter,
        timestamp: indexed.anchoredAt
          ? Math.floor(new Date(indexed.anchoredAt).getTime() / 1000)
          : null,
        anchoredAt: indexed.anchoredAt,
        blockNumber: indexed.blockNumber?.toString() ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /proofs/:proposalId/content
 * Fetch actual proof content from IPFS.
 */
async function getProofContent(req, res, next) {
  try {
    const proposalId = req.params.proposalId;
    const pr = getProofRegistry();
    const onChainProof = await pr.getProof(proposalId);

    if (!onChainProof.ipfsCid) throw new NotFoundError("No proof found");

    const content = await fetchFromIPFS(onChainProof.ipfsCid);
    res.json({
      success: true,
      data: { cid: onChainProof.ipfsCid, content: content.data },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /proofs/:proposalId/verify
 * Full integrity verification: re-fetches IPFS, re-derives hash, fraud-signal checks.
 */
async function verifyProof(req, res, next) {
  try {
    const result = await verifyProofIntegrity(req.params.proposalId);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /proofs/map
 * Returns all anchored proofs that have cached GPS coordinates.
 * GPS is populated the first time a proof is verified via /verify.
 */
async function getProofMap(_req, res, next) {
  try {
    const locations = [];
    for (const [proposalId, proof] of store.proofs.entries()) {
      const geo = proof.geoData || proof.gps;
      if (geo) {
        locations.push({
          proposalId,
          lat: geo.lat,
          lng: geo.lng,
          campaignId: proof.campaignId ?? null,
          cid: proof.ipfsCid ?? proof.cid ?? null,
          anchoredAt: proof.anchoredAt ?? null,
        });
      }
    }
    res.json({ success: true, data: { locations } });
  } catch (err) {
    next(err);
  }
}

export {
  uploadProofFile,
  uploadBundle,
  getProof,
  getProofContent,
  verifyProof,
  getProofMap,
};
