/**
 * api.js — Centralized API client for the ReliefChain backend.
 * Base URL is read from VITE_API_URL env var (falls back to /api for the
 * Vite dev proxy).
 */

const BASE = import.meta.env.VITE_API_URL ?? "/api";

function getAuthHeader() {
  const token = localStorage.getItem("rc_jwt");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
      ...(options.headers ?? {}),
    },
    ...options,
  });

  let body;
  const ct = res.headers.get("content-type") ?? "";
  if (ct.includes("application/json")) {
    body = await res.json();
  } else {
    body = await res.text();
  }

  if (!res.ok) {
    const message =
      (typeof body === "object" && body?.error?.message) ||
      (typeof body === "string" && body) ||
      `HTTP ${res.status}`;
    throw new Error(message);
  }
  return body;
}

export const auth = {
  nonce: () => request("/auth/nonce"),
  verify: (message, signature) =>
    request("/auth/verify", {
      method: "POST",
      body: JSON.stringify({ message, signature }),
    }),
};

export const campaigns = {
  list: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/campaigns${qs ? `?${qs}` : ""}`);
  },
  get: (id) => request(`/campaigns/${id}`),
  stats: (id, params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/campaigns/${id}/stats${qs ? `?${qs}` : ""}`);
  },
};

export const donations = {
  list: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/donations${qs ? `?${qs}` : ""}`);
  },
  stats: () => request("/donations/stats"),
  byTx: (txHash) => request(`/donations/tx/${txHash}`),
  byDonor: (address, params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/donations/donor/${address}${qs ? `?${qs}` : ""}`);
  },
};

export const proposals = {
  list: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/proposals${qs ? `?${qs}` : ""}`);
  },
  get: (id) => request(`/proposals/${id}`),
  encodeRelease: (body) =>
    request("/proposals/encode-release", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  validateRelease: (body) =>
    request("/proposals/validate-release", {
      method: "POST",
      body: JSON.stringify(body),
    }),
};

export const proofs = {
  uploadFile: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return request("/proofs/upload", {
      method: "POST",
      headers: { ...getAuthHeader() }, // omit Content-Type for multipart
      body: fd,
    });
  },
  uploadBundle: (bundle) =>
    request("/proofs/upload-bundle", {
      method: "POST",
      body: JSON.stringify(bundle),
    }),
  get: (cid) => request(`/proofs/${cid}`),
  content: (cid) => request(`/proofs/${cid}/content`),
  verify: (cid) => request(`/proofs/${cid}/verify`),
  map: () => request("/proofs/map"),
};

export const releases = {
  list: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/releases${qs ? `?${qs}` : ""}`);
  },
  request: (proposalId) => request(`/releases/request/${proposalId}`),
};

export const identity = {
  list: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/identity${qs ? `?${qs}` : ""}`);
  },
  stats: () => request("/identity/stats"),
  check: (address) => request(`/identity/${address}`),
};

export const health = () => request("/health");
