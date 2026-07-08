import { Router } from "express";
import { z } from "zod";
import {
  listProposals,
  getProposal,
  encodeReleaseProposal,
  validateRelease,
} from "../controllers/proposalController.js";
import {
  validateQuery,
  validateBody,
  paginationQuery,
  ethAddress,
  bytes32,
  uint256String,
} from "../middleware/validate.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.get("/", validateQuery(paginationQuery), listProposals);
router.get("/:id", getProposal);

// Encode a release proposal (for front-end to submit on-chain)
const encodeReleaseSchema = z.object({
  campaignId: z.number().int().positive(),
  proposalId: uint256String,
  beneficiary: ethAddress,
  amount: uint256String,
  proofHash: bytes32,
});

router.post(
  "/encode-release",
  requireAuth,
  validateBody(encodeReleaseSchema),
  encodeReleaseProposal,
);

const validateReleaseSchema = z.object({
  campaignId: z.number().int().positive(),
  proposalId: uint256String,
  amount: uint256String,
  proofHash: bytes32,
});

router.post(
  "/validate-release",
  validateBody(validateReleaseSchema),
  validateRelease,
);

export default router;
