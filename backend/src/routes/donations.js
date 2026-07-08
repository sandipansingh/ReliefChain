import { Router } from "express";
import {
  listDonations,
  getDonationStats,
  getDonationByTx,
  getDonorHistory,
} from "../controllers/donationController.js";
import { validateQuery, paginationQuery } from "../middleware/validate.js";

const router = Router();

router.get("/", validateQuery(paginationQuery), listDonations);
router.get("/stats", getDonationStats);
router.get("/tx/:txHash", getDonationByTx);
router.get("/donor/:address", validateQuery(paginationQuery), getDonorHistory);

export default router;
