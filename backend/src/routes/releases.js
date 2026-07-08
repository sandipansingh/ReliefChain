import { Router } from "express";
import {
  listReleases,
  getReleaseRequest,
} from "../controllers/releaseController.js";
import { validateQuery, paginationQuery } from "../middleware/validate.js";

const router = Router();

router.get("/", validateQuery(paginationQuery), listReleases);
router.get("/request/:proposalId", getReleaseRequest);

export default router;
