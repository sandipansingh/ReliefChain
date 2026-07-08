import { PinataSDK } from "pinata-web3";
import crypto from "crypto";
import { ethers } from "ethers";
import multer from "multer";
import config from "../config/index.js";
import logger from "../utils/logger.js";
import { AppError } from "../utils/errors.js";

let pinata;

function getPinata() {
  if (!pinata) {
    pinata = new PinataSDK({
      pinataJwt: config.ipfs.pinataJwt,
      pinataGateway: config.ipfs.pinataGateway,
    });
    logger.info("Pinata IPFS client initialized");
  }
  return pinata;
}

const MAX_FILE_SIZE = 50 * 1024 * 1024;

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "application/json",
  "video/mp4",
]);

/**
 * Upload a single file (Buffer) to IPFS via Pinata.
 * Returns { cid, contentHash, size }.
 *
 * @param {Buffer} fileBuffer - Raw file bytes
 * @param {string} fileName - Original filename
 * @param {string} mimeType - MIME type
 * @param {object} metadata - Additional Pinata metadata (keyvalues)
 */
async function uploadFile(fileBuffer, fileName, mimeType, metadata = {}) {
  if (fileBuffer.length > MAX_FILE_SIZE) {
    throw new AppError("File exceeds 50 MB limit", 413, "FILE_TOO_LARGE");
  }

  if (!ALLOWED_TYPES.has(mimeType)) {
    throw new AppError(
      `Unsupported file type: ${mimeType}. Allowed: ${[...ALLOWED_TYPES].join(
        ", ",
      )}`,
      400,
      "INVALID_FILE_TYPE",
    );
  }

  // Compute keccak256 content hash (matches on-chain verification)
  const contentHash =
    "0x" + crypto.createHash("sha256").update(fileBuffer).digest("hex");
  // For on-chain matching, we use ethers keccak256
  const keccakHash = ethers.keccak256(fileBuffer);

  const file = new File([fileBuffer], fileName, { type: mimeType });

  const result = await getPinata()
    .upload.file(file)
    .addMetadata({
      name: fileName,
      keyvalues: {
        ...metadata,
        contentHash: keccakHash,
        uploadedAt: new Date().toISOString(),
      },
    });

  logger.info(
    `File uploaded to IPFS: cid=${result.IpfsHash}, size=${fileBuffer.length}`,
  );

  return {
    cid: result.IpfsHash,
    contentHash: keccakHash,
    size: fileBuffer.length,
    mimeType,
  };
}

/**
 * Upload a JSON proof bundle to IPFS.
 * Used for composite proofs (geotagged photos, invoices, attestations).
 *
 * @param {object} proofBundle - The proof data object
 * @param {object} metadata - Pinata metadata
 */
async function uploadProofBundle(proofBundle, metadata = {}) {
  const jsonString = JSON.stringify(proofBundle);
  const jsonBuffer = Buffer.from(jsonString, "utf-8");

  const keccakHash = ethers.keccak256(jsonBuffer);

  const result = await getPinata()
    .upload.json(proofBundle)
    .addMetadata({
      name: `proof-${metadata.proposalId || "unknown"}.json`,
      keyvalues: {
        type: "proof-bundle",
        contentHash: keccakHash,
        ...metadata,
      },
    });

  logger.info(`Proof bundle uploaded to IPFS: cid=${result.IpfsHash}`);

  return {
    cid: result.IpfsHash,
    contentHash: keccakHash,
    size: jsonBuffer.length,
  };
}

/**
 * Fetch content from IPFS via the Pinata gateway.
 */
async function fetchFromIPFS(cid) {
  const data = await getPinata().gateways.get(cid);
  return data;
}

/**
 * Pin an existing CID (if uploaded elsewhere).
 */
async function pinByCid(cid, name) {
  const result = await getPinata().upload.cid(cid).addMetadata({ name });
  return result;
}

/**
 * Create a multer configuration for handling file uploads.
 */
function getMulterConfig() {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_SIZE },
    fileFilter: (_req, file, cb) => {
      if (ALLOWED_TYPES.has(file.mimetype)) {
        cb(null, true);
      } else {
        cb(
          new AppError(
            `Unsupported file type: ${file.mimetype}`,
            400,
            "INVALID_FILE_TYPE",
          ),
        );
      }
    },
  });
}

export {
  uploadFile,
  uploadProofBundle,
  fetchFromIPFS,
  pinByCid,
  getMulterConfig,
  ALLOWED_TYPES,
  MAX_FILE_SIZE,
};
