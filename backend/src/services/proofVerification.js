/**
 * proofVerification.js — Proof integrity verification service.
 * Checks on-chain anchor, re-derives the IPFS content hash, and extracts
 * JPEG EXIF GPS coordinates from geo-tagged proof photos.
 */

import { ethers } from "ethers";
import { getProofRegistry } from "./blockchain.js";
import { fetchFromIPFS } from "./ipfs.js";
import store from "../store/index.js";
import logger from "../utils/logger.js";


function u16(buf, off, le) {
  return le ? buf.readUInt16LE(off) : buf.readUInt16BE(off);
}
function u32(buf, off, le) {
  return le ? buf.readUInt32LE(off) : buf.readUInt32BE(off);
}

function rationalToDecimal(tiffBuf, offset, le) {
  const toDecimal = (n, d) => (d === 0 ? 0 : n / d);
  return (
    toDecimal(u32(tiffBuf, offset, le), u32(tiffBuf, offset + 4, le)) +
    toDecimal(u32(tiffBuf, offset + 8, le), u32(tiffBuf, offset + 12, le)) /
      60 +
    toDecimal(u32(tiffBuf, offset + 16, le), u32(tiffBuf, offset + 20, le)) /
      3600
  );
}

function parseExifGPS(tiffBuf) {
  try {
    if (tiffBuf.length < 8) return null;
    const le = tiffBuf.slice(0, 2).toString("ascii") === "II";
    if (u16(tiffBuf, 2, le) !== 42) return null;

    const ifd0Off = u32(tiffBuf, 4, le);
    const ifd0Count = u16(tiffBuf, ifd0Off, le);
    let gpsIFDOff = null;
    for (let i = 0; i < ifd0Count; i++) {
      const e = ifd0Off + 2 + i * 12;
      if (e + 12 > tiffBuf.length) break;
      if (u16(tiffBuf, e, le) === 0x8825) {
        gpsIFDOff = u32(tiffBuf, e + 8, le);
        break;
      }
    }
    if (gpsIFDOff === null || gpsIFDOff + 2 >= tiffBuf.length) return null;

    const gps = { latRef: "N", lngRef: "E" };
    const gpsCount = u16(tiffBuf, gpsIFDOff, le);
    for (let i = 0; i < gpsCount; i++) {
      const e = gpsIFDOff + 2 + i * 12;
      if (e + 12 > tiffBuf.length) break;
      const tag = u16(tiffBuf, e, le);
      const valOff = e + 8;
      if (tag === 0x0001) gps.latRef = String.fromCharCode(tiffBuf[valOff]);
      else if (tag === 0x0002)
        gps.lat = rationalToDecimal(tiffBuf, u32(tiffBuf, valOff, le), le);
      else if (tag === 0x0003)
        gps.lngRef = String.fromCharCode(tiffBuf[valOff]);
      else if (tag === 0x0004)
        gps.lng = rationalToDecimal(tiffBuf, u32(tiffBuf, valOff, le), le);
    }
    if (gps.lat === undefined || gps.lng === undefined) return null;
    return {
      lat: gps.latRef === "S" ? -gps.lat : gps.lat,
      lng: gps.lngRef === "W" ? -gps.lng : gps.lng,
    };
  } catch {
    return null;
  }
}

function extractJpegGPS(buffer) {
  try {
    if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8)
      return null;
    let offset = 2;
    while (offset < buffer.length - 3) {
      if (buffer[offset] !== 0xff) break;
      const marker = buffer[offset + 1];
      if (offset + 4 > buffer.length) break;
      const segLen = buffer.readUInt16BE(offset + 2);
      if (marker === 0xe1 && segLen > 6) {
        const app1 = buffer.slice(offset + 4, offset + 2 + segLen);
        if (
          app1[0] === 0x45 &&
          app1[1] === 0x78 &&
          app1[2] === 0x69 &&
          app1[3] === 0x66 &&
          app1[4] === 0x00 &&
          app1[5] === 0x00
        ) {
          return parseExifGPS(app1.slice(6));
        }
      }
      offset += 2 + segLen;
    }
  } catch {
    /* malformed JPEG */
  }
  return null;
}


async function verifyProofIntegrity(proposalId) {
  const pr = getProofRegistry();

  const isAnchored = await pr.isAnchored(proposalId);
  if (!isAnchored) {
    return {
      isValid: false,
      fraudSignals: ["NOT_ANCHORED"],
      details: { proposalId, message: "No proof anchored for this proposal" },
      geoData: null,
    };
  }

  const onChain = await pr.getProof(proposalId);
  const storedHash = onChain.contentHash;
  const cid = onChain.ipfsCid;

  const fraudSignals = [];
  const details = {
    proposalId,
    cid,
    storedHash,
    refetchedHash: null,
    hashMatch: null,
    submitter: onChain.submitter,
    timestamp: Number(onChain.timestamp),
  };
  let geoData = null;

  try {
    const ipfsResult = await fetchFromIPFS(cid);
    const raw = ipfsResult.data;
    let fetchedBuffer;
    if (Buffer.isBuffer(raw)) fetchedBuffer = raw;
    else if (raw instanceof Uint8Array) fetchedBuffer = Buffer.from(raw);
    else if (typeof raw === "string") fetchedBuffer = Buffer.from(raw, "utf-8");
    else fetchedBuffer = Buffer.from(JSON.stringify(raw), "utf-8");

    details.refetchedHash = ethers.keccak256(fetchedBuffer);
    details.hashMatch =
      details.refetchedHash.toLowerCase() === storedHash.toLowerCase();

    if (!details.hashMatch) {
      fraudSignals.push("HASH_MISMATCH");
      logger.warn(
        `[ProofVerification] Hash mismatch — proposal=${proposalId} stored=${storedHash} re-derived=${details.refetchedHash}`,
      );
    }

    const mime = (ipfsResult.contentType ?? "").split(";")[0].trim();
    if (mime === "image/jpeg") {
      geoData = extractJpegGPS(fetchedBuffer);
      if (geoData) {
        logger.info(
          `[ProofVerification] GPS found — proposal=${proposalId} lat=${geoData.lat} lng=${geoData.lng}`,
        );
        // Cache GPS in the store so /proofs/map can serve it without re-fetching
        const stored = store.proofs.get(String(proposalId));
        if (stored) stored.geoData = geoData;
      }
    }
  } catch (fetchErr) {
    details.ipfsFetchError = fetchErr.message;
    fraudSignals.push("IPFS_FETCH_FAILED");
    logger.error(
      `[ProofVerification] IPFS fetch failed — cid=${cid}`,
      fetchErr,
    );
  }

  return {
    isValid: fraudSignals.length === 0,
    fraudSignals,
    details,
    geoData,
  };
}

export { verifyProofIntegrity };
