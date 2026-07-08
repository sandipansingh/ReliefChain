/**
 * ProofVerificationCard.jsx — Read-only proof evidence card for DAO voters.
 *
 * Fetches proof data for a proposal and displays:
 *  - On-chain anchor status (anchored / not anchored)
 *  - Hash integrity check result (fetched from /verify endpoint)
 *  - IPFS CID with gateway link
 *  - Submitter address
 *  - Fraud signals, if any
 *  - Geo coordinates if present in the verification result
 */

import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { proofs as proofsApi } from "../../lib/api";
import { ipfsUrl } from "../../lib/ipfs";
import { shortHash, shortAddress, formatDatetime } from "../../lib/formatters";
import Spinner from "../common/Spinner";
import MiniMap from "../map/MiniMap";


function IconShield({ className = "w-5 h-5", filled = false }) {
  return (
    <svg
      className={className}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.5}
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
      />
    </svg>
  );
}

function IconExternalLink({ className = "w-4 h-4" }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
      />
    </svg>
  );
}

function IconMapPin({ className = "w-4 h-4" }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z"
      />
    </svg>
  );
}

function IconWarning({ className = "w-4 h-4" }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
      />
    </svg>
  );
}

function IconCheck({ className = "w-4 h-4" }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      viewBox="0 0 24 24"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  );
}

function IconX({ className = "w-4 h-4" }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6 18L18 6M6 6l12 12"
      />
    </svg>
  );
}


const FRAUD_SIGNAL_LABELS = {
  HASH_MISMATCH:
    "Content hash mismatch — IPFS file may have been tampered with",
  MAGIC_BYTES_MISMATCH:
    "File magic bytes don't match declared MIME type — possible forgery",
  DUPLICATE_CONTENT: "Same file hash is anchored on a different proposal",
  SUSPICIOUSLY_SMALL: "File is implausibly small for its declared type",
  IPFS_FETCH_FAILED:
    "Could not retrieve content from IPFS — gateway may be unavailable",
};


function HashRow({ label, value, match }) {
  const color =
    match === true
      ? "text-success"
      : match === false
      ? "text-ember"
      : "text-text-dim";
  return (
    <div>
      <p className="text-text-muted text-xs font-mono uppercase tracking-widest mb-0.5">
        {label}
      </p>
      <div className="flex items-center gap-2">
        <p className={`font-mono text-xs break-all ${color}`}>{value ?? "—"}</p>
        {match === true && (
          <IconCheck className="w-3 h-3 text-success flex-shrink-0" />
        )}
        {match === false && (
          <IconX className="w-3 h-3 text-ember flex-shrink-0" />
        )}
      </div>
    </div>
  );
}

function GeoTag({ lat, lng }) {
  const latStr =
    lat >= 0 ? `${lat.toFixed(6)}°N` : `${Math.abs(lat).toFixed(6)}°S`;
  const lngStr =
    lng >= 0 ? `${lng.toFixed(6)}°E` : `${Math.abs(lng).toFixed(6)}°W`;

  const mapUrl = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}&zoom=12`;

  return (
    <a
      href={mapUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 text-xs font-mono text-amber hover:text-amber/80 transition-colors"
    >
      <IconMapPin className="w-3.5 h-3.5 flex-shrink-0" />
      {latStr}, {lngStr}
      <IconExternalLink className="w-3 h-3" />
    </a>
  );
}


/**
 * @param {object} props
 * @param {string} props.proposalId - The proposal ID to fetch and display proof for
 */
export default function ProofVerificationCard({ proposalId }) {
  // Fetch basic proof metadata (on-chain: cid, hash, submitter, timestamp)
  const {
    data: proofData,
    isLoading: loadingProof,
    isError: proofError,
  } = useQuery({
    queryKey: ["proof", proposalId],
    queryFn: () => proofsApi.get(proposalId),
    staleTime: 60_000,
    retry: 1,
    enabled: !!proposalId,
  });

  // Fetch verification result (IPFS re-fetch + hash comparison + fraud signals)
  const {
    data: verifyData,
    isLoading: loadingVerify,
    isError: verifyError,
  } = useQuery({
    queryKey: ["proof-verify", proposalId],
    queryFn: () => proofsApi.verify(proposalId),
    staleTime: 120_000,
    retry: 1,
    enabled: !!proposalId,
  });

  const proof = proofData?.data;
  const verification = verifyData?.data;

  const isLoading = loadingProof || loadingVerify;
  const hasProof = !!proof && proof.ipfsCid;
  const fraudSignals = verification?.fraudSignals ?? [];
  const hasFraud = fraudSignals.length > 0;
  const isValid = verification?.isValid;
  const geoData = verification?.geoData;

  const ipfsLink = hasProof ? ipfsUrl(proof.ipfsCid) : null;

  if (!proposalId) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={[
        "rounded-xl border overflow-hidden",
        hasFraud
          ? "border-ember/40 bg-ember/5"
          : hasProof
          ? "border-success/30 bg-success/5"
          : "border-border bg-raised",
      ].join(" ")}
    >
      <div className="px-4 py-3 border-b border-current/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <IconShield
            className={`w-4 h-4 ${
              hasFraud
                ? "text-ember"
                : hasProof && isValid
                ? "text-success"
                : "text-text-muted"
            }`}
            filled={hasProof && isValid && !hasFraud}
          />
          <span className="font-mono text-xs uppercase tracking-widest text-text-muted">
            Evidence Verification
          </span>
        </div>
        {isLoading && <Spinner size="sm" color="amber" />}
        {!isLoading && (
          <span
            className={[
              "font-mono text-xs px-2 py-0.5 rounded-full border",
              hasFraud
                ? "text-ember border-ember/30 bg-ember/10"
                : hasProof && isValid
                ? "text-success border-success/30 bg-success/10"
                : hasProof
                ? "text-amber border-amber/30 bg-amber/10"
                : "text-text-muted border-border",
            ].join(" ")}
          >
            {hasFraud
              ? "Fraud Signals"
              : hasProof && isValid
              ? "Verified"
              : hasProof
              ? "Anchored"
              : "No Proof"}
          </span>
        )}
      </div>

      <div className="px-4 py-4 space-y-4">
        {/* Not anchored state */}
        {!isLoading && (proofError || !hasProof) && (
          <div className="text-center py-4">
            <p className="text-text-muted text-sm font-body">
              No proof has been anchored on-chain for this proposal.
            </p>
            <p className="text-text-muted text-xs font-mono mt-1">
              The NGO must upload evidence before this proposal can be verified.
            </p>
          </div>
        )}

        {/* Proof found */}
        {!isLoading && hasProof && (
          <>
            <div>
              <p className="text-text-muted text-xs font-mono uppercase tracking-widest mb-1">
                IPFS CID
              </p>
              <div className="flex items-center gap-2">
                <p className="font-mono text-xs text-cyan break-all flex-1">
                  {proof.ipfsCid}
                </p>
                {ipfsLink && (
                  <a
                    href={ipfsLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-text-muted hover:text-cyan transition-colors flex-shrink-0"
                    title="Open in IPFS gateway"
                  >
                    <IconExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <HashRow
                label="On-chain content hash"
                value={shortHash(proof.contentHash ?? "", 16)}
                match={null}
              />
              {verification?.details?.refetchedHash && (
                <HashRow
                  label="Re-derived from IPFS"
                  value={shortHash(verification.details.refetchedHash, 16)}
                  match={verification.details.hashMatch}
                />
              )}
            </div>

            <div className="flex justify-between text-xs font-mono">
              <div>
                <p className="text-text-muted uppercase tracking-widest mb-0.5">
                  Submitter
                </p>
                <p className="text-text">
                  {shortAddress(proof.submitter ?? "")}
                </p>
              </div>
              <div className="text-right">
                <p className="text-text-muted uppercase tracking-widest mb-0.5">
                  Anchored
                </p>
                <p className="text-text">
                  {proof.timestamp
                    ? formatDatetime(
                        new Date(proof.timestamp * 1000).toISOString(),
                      )
                    : "—"}
                </p>
              </div>
            </div>

            {geoData && (
              <div>
                <p className="text-text-muted text-xs font-mono uppercase tracking-widest mb-1">
                  GPS Location
                </p>
                <GeoTag lat={geoData.lat} lng={geoData.lng} />
                <MiniMap lat={geoData.lat} lng={geoData.lng} />
              </div>
            )}

            {verification?.details?.fileSizeBytes != null && (
              <div className="flex gap-4 text-xs font-mono">
                {verification.details.mimeType && (
                  <div>
                    <p className="text-text-muted uppercase tracking-widest mb-0.5">
                      Type
                    </p>
                    <p className="text-text">{verification.details.mimeType}</p>
                  </div>
                )}
                <div>
                  <p className="text-text-muted uppercase tracking-widest mb-0.5">
                    Size
                  </p>
                  <p className="text-text">
                    {(verification.details.fileSizeBytes / 1024).toFixed(1)} KB
                  </p>
                </div>
                {verification.details.magicBytesValid != null && (
                  <div>
                    <p className="text-text-muted uppercase tracking-widest mb-0.5">
                      Signature
                    </p>
                    <p
                      className={
                        verification.details.magicBytesValid
                          ? "text-success"
                          : "text-ember"
                      }
                    >
                      {verification.details.magicBytesValid
                        ? "Valid"
                        : "Mismatch"}
                    </p>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* Fraud signals */}
        {hasFraud && (
          <div className="space-y-2">
            <p className="font-mono text-xs text-ember uppercase tracking-widest">
              Fraud Signals Detected
            </p>
            {fraudSignals.map((signal) => (
              <div
                key={signal}
                className="flex items-start gap-2 bg-ember/10 border border-ember/20 rounded-lg px-3 py-2"
              >
                <IconWarning className="w-3.5 h-3.5 text-ember mt-0.5 flex-shrink-0" />
                <p className="text-ember text-xs font-body">
                  {FRAUD_SIGNAL_LABELS[signal] ?? signal}
                </p>
              </div>
            ))}
          </div>
        )}

        {verifyError && (
          <p className="text-text-muted text-xs font-mono">
            Integrity check unavailable — on-chain data only.
          </p>
        )}
      </div>
    </motion.div>
  );
}
