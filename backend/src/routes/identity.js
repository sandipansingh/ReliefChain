import { Router } from "express";
import {
  checkIdentity,
  getIdentityStats,
  listIdentities,
} from "../controllers/identityController.js";
import { validateQuery, paginationQuery } from "../middleware/validate.js";

const router = Router();

router.get("/", validateQuery(paginationQuery), listIdentities);
router.get("/stats", getIdentityStats);
router.get("/:address", checkIdentity);

export default router;
