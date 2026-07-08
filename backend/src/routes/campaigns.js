import { Router } from "express";
import {
  listCampaigns,
  getCampaign,
  getCampaignStats,
} from "../controllers/campaignController.js";
import { validateQuery, paginationQuery } from "../middleware/validate.js";

const router = Router();

router.get("/", validateQuery(paginationQuery), listCampaigns);
router.get("/:id", getCampaign);
router.get("/:id/stats", validateQuery(paginationQuery), getCampaignStats);

export default router;
