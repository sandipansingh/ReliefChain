import { Router } from "express";
import { z } from "zod";
import {
  uploadProofFile,
  uploadBundle,
  getProof,
  getProofContent,
  verifyProof,
  getProofMap,
} from "../controllers/proofController.js";
import { validateBody } from "../middleware/validate.js";
import { requireAuth } from "../middleware/auth.js";
import { uploadLimiter } from "../middleware/rateLimiter.js";
import { getMulterConfig } from "../services/ipfs.js";

const router = Router();
const upload = getMulterConfig();

router.post(
  "/upload",
  requireAuth,
  uploadLimiter,
  upload.single("file"),
  uploadProofFile,
);

const bundleSchema = z.object({
  proposalId: z.string(),
  evidence: z.array(
    z.object({
      type: z.enum(["image", "document", "video", "attestation", "invoice"]),
      cid: z.string().min(1),
      description: z.string().optional(),
      geoTag: z
        .object({
          lat: z.number(),
          lng: z.number(),
        })
        .optional(),
    }),
  ),
  metadata: z
    .object({
      campaignId: z.number().int().positive().optional(),
      beneficiaryCount: z.number().int().nonnegative().optional(),
      region: z.string().optional(),
      description: z.string().optional(),
    })
    .optional()
    .default({}),
});

router.post(
  "/upload-bundle",
  requireAuth,
  uploadLimiter,
  validateBody(bundleSchema),
  uploadBundle,
);

// Map of all GPS-located proofs (must come before /:proposalId to avoid shadowing)
router.get("/map", getProofMap);

router.get("/:proposalId", getProof);
router.get("/:proposalId/content", getProofContent);
router.get("/:proposalId/verify", verifyProof);

export default router;
