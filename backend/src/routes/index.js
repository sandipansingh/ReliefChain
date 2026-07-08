import { Router } from "express";

import campaignRoutes from "./campaigns.js";
import donationRoutes from "./donations.js";
import proposalRoutes from "./proposals.js";
import proofRoutes from "./proofs.js";
import identityRoutes from "./identity.js";
import releaseRoutes from "./releases.js";
import authRoutes from "./auth.js";

const router = Router();

router.use("/auth", authRoutes);
router.use("/campaigns", campaignRoutes);
router.use("/donations", donationRoutes);
router.use("/proposals", proposalRoutes);
router.use("/proofs", proofRoutes);
router.use("/identity", identityRoutes);
router.use("/releases", releaseRoutes);

// Health check
router.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

export default router;
