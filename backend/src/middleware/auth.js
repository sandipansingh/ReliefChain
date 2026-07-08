import { SiweMessage } from "siwe";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { UnauthorizedError } from "../utils/errors.js";
import logger from "../utils/logger.js";
import config from "../config/index.js";
import { cacheGet, cacheSet, cacheDel } from "../services/cache.js";

/*
 * SIWE (Sign-In with Ethereum) authentication middleware.
 *
 * Flow:
 * 1. Client requests a nonce via GET /auth/nonce
 * 2. Client signs a SIWE message with their wallet
 * 3. Client sends { message, signature } to POST /auth/verify
 * 4. Server validates SIWE, issues a JWT session token
 * 5. Subsequent requests send: Authorization: Bearer <token>
 *
 * The verified wallet address is placed on req.wallet.
 */

const NONCE_PREFIX = "siwe:nonce:";
const NONCE_TTL_SECONDS = 5 * 60; // 5 minutes

function generateNonce() {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let nonce = "";
  const bytes = crypto.randomBytes(32);
  for (const byte of bytes) {
    nonce += chars[byte % chars.length];
  }
  return nonce;
}

async function issueNonce(req, res) {
  const nonce = generateNonce();
  cacheSet(`${NONCE_PREFIX}${nonce}`, "1", NONCE_TTL_SECONDS);
  res.json({ success: true, data: { nonce } });
}

async function verifySiweMessage(message, signature) {
  const siweMessage = new SiweMessage(message);

  const nonceKey = `${NONCE_PREFIX}${siweMessage.nonce}`;
  const exists = cacheGet(nonceKey);
  if (!exists) throw new UnauthorizedError("Invalid or expired nonce");

  if (siweMessage.chainId !== config.blockchain.chainId) {
    throw new UnauthorizedError("Chain ID mismatch");
  }

  const { data: fields } = await siweMessage.verify({ signature });

  cacheDel(nonceKey);

  return fields.address;
}

function signJwt(address) {
  return jwt.sign(
    { sub: address.toLowerCase(), typ: "access" },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn },
  );
}

async function requireAuth(req, _res, next) {
  try {
    const authHeader = req.headers["authorization"];

    if (!authHeader?.startsWith("Bearer ")) {
      throw new UnauthorizedError(
        "Missing authentication: provide Authorization: Bearer <token>",
      );
    }
    const token = authHeader.slice(7);
    const payload = jwt.verify(token, config.jwt.secret);
    req.wallet = payload.sub;
    return next();
  } catch (err) {
    if (err instanceof UnauthorizedError) return next(err);
    if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
      return next(new UnauthorizedError("Invalid or expired token"));
    }
    logger.error("Auth verification failed:", err);
    next(new UnauthorizedError("Authentication failed"));
  }
}

async function optionalAuth(req, _res, next) {
  try {
    const authHeader = req.headers["authorization"];

    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7);
      const payload = jwt.verify(token, config.jwt.secret);
      req.wallet = payload.sub;
    }
    next();
  } catch {
    next();
  }
}

export { requireAuth, optionalAuth, issueNonce, verifySiweMessage, signJwt };
