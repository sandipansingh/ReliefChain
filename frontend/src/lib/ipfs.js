/**
 * ipfs.js — IPFS gateway helpers for fetching proof content.
 * All file uploads go through the backend /api/proofs/upload endpoint.
 */

const GATEWAY = import.meta.env.VITE_IPFS_GATEWAY ?? "https://ipfs.io/ipfs";

export function ipfsUrl(cid) {
  if (!cid) return null;
  const cleanCid = cid.startsWith("ipfs://") ? cid.slice(7) : cid;
  return `${GATEWAY}/${cleanCid}`;
}

export function ipfsThumbnailUrl(cid, width = 400) {
  const url = ipfsUrl(cid);
  // Use Cloudflare IPFS gateway for image resizing when available
  const cfGateway = import.meta.env.VITE_CF_IPFS_GATEWAY;
  if (cfGateway && cid) {
    const cleanCid = cid.startsWith("ipfs://") ? cid.slice(7) : cid;
    return `${cfGateway}/${cleanCid}?width=${width}`;
  }
  return url;
}

export function getFileType(mimetype = "") {
  if (mimetype.startsWith("image/")) return "image";
  if (mimetype.startsWith("video/")) return "video";
  if (mimetype === "application/pdf") return "document";
  return "file";
}

export const ACCEPTED_PROOF_TYPES = {
  "image/*": [".jpg", ".jpeg", ".png", ".webp"],
  "video/mp4": [".mp4"],
  "application/pdf": [".pdf"],
};

export const MAX_PROOF_FILE_SIZE = 10 * 1024 * 1024;

export function validateProofFile(file) {
  if (!file) return "No file selected";
  if (file.size > MAX_PROOF_FILE_SIZE) {
    return `File too large (max ${MAX_PROOF_FILE_SIZE / 1024 / 1024} MB)`;
  }
  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "video/mp4",
    "application/pdf",
  ];
  if (!allowedTypes.includes(file.type)) {
    return "Unsupported file type. Use JPEG, PNG, WebP, MP4, or PDF.";
  }
  return null;
}
