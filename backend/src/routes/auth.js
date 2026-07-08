import { Router } from "express";
import { issueNonce, verifySiweMessage, signJwt } from "../middleware/auth.js";
import { authLimiter } from "../middleware/rateLimiter.js";
import { UnauthorizedError } from "../utils/errors.js";
import { getNGORequestManager } from "../services/blockchain.js";

const router = Router();

/**
 * GET /auth/nonce
 * Issue a SIWE nonce for the client to sign.
 */
router.get("/nonce", authLimiter, issueNonce);

/**
 * POST /auth/verify
 * Verify a SIWE-signed message and return the wallet + on-chain status.
 */
router.post("/verify", authLimiter, async (req, res, next) => {
  try {
    const { message, signature } = req.body;

    if (!message || !signature) {
      throw new UnauthorizedError("Missing message or signature");
    }

    const walletAddress = await verifySiweMessage(message, signature);

    const nrm = getNGORequestManager();
    const isVerified = await nrm.isVerified(walletAddress);

    const token = signJwt(walletAddress);

    res.json({
      success: true,
      data: {
        address: walletAddress,
        isVerified,
        token,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
