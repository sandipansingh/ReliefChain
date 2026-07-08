/**
 * ProofBundleBuilder.jsx — Multi-step proof assembly wizard for NGO operators.
 *
 * Steps:
 *  1. Select proof type (geo-photo, invoice, logistics, other)
 *  2. Upload evidence files (type-specific guidance and validation)
 *  3. Review evidence and add metadata
 *  4. Upload bundle to IPFS via backend
 *  5. Anchor bundle CID on-chain via ProofRegistry
 *
 * On completion calls onComplete({ cid, contentHash }) so the parent page
 * can pre-fill the Proposal Encoder with the returned hash.
 */

import { useState, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useMutation } from "@tanstack/react-query";
import { proofs as proofsApi } from "../../lib/api";
import { validateProofFile } from "../../lib/ipfs";
import { shortHash } from "../../lib/formatters";
import { useProofAnchor } from "../../hooks/useProofAnchor";
import Button from "../common/Button";
import TxStatus from "../common/TxStatus";


function IconCamera({ className = "w-5 h-5" }) {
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
        d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z"
      />
    </svg>
  );
}

function IconDocument({ className = "w-5 h-5" }) {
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
        d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
      />
    </svg>
  );
}

function IconTruck({ className = "w-5 h-5" }) {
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
        d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 00-10.026 0 1.106 1.106 0 00-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12"
      />
    </svg>
  );
}

function IconUpload({ className = "w-5 h-5" }) {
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
        d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
      />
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

function IconCheck({ className = "w-5 h-5" }) {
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

function IconLink({ className = "w-4 h-4" }) {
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
        d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m13.35-.622l1.757-1.757a4.5 4.5 0 00-6.364-6.364l-4.5 4.5a4.5 4.5 0 001.242 7.244"
      />
    </svg>
  );
}


const PROOF_TYPES = [
  {
    id: "geo-photo",
    label: "Geo-Tagged Photo",
    icon: IconCamera,
    color: "amber",
    description:
      "Field photos from the disaster site. JPEG recommended for embedded GPS EXIF data.",
    accept: "image/jpeg,image/png,image/webp",
    acceptLabel: "JPEG · PNG · WebP",
    hint: "Use photos taken directly on a smartphone for the best GPS accuracy.",
  },
  {
    id: "invoice",
    label: "Invoice / Receipt",
    icon: IconDocument,
    color: "cyan",
    description:
      "Payment receipts, supplier invoices, or purchase orders in PDF format.",
    accept: "application/pdf",
    acceptLabel: "PDF",
    hint: "Ensure vendor name, date, and line-item totals are visible.",
  },
  {
    id: "logistics",
    label: "Logistics Document",
    icon: IconTruck,
    color: "violet",
    description:
      "Shipping manifests, delivery confirmations, or inventory records.",
    accept: "application/pdf,image/jpeg,image/png",
    acceptLabel: "PDF · JPEG · PNG",
    hint: "Include tracking numbers and recipient signatures where available.",
  },
  {
    id: "other",
    label: "Other Evidence",
    icon: IconDocument,
    color: "success",
    description:
      "Any other supporting documentation (reports, attestations, videos).",
    accept: "image/jpeg,image/png,image/webp,application/pdf,video/mp4",
    acceptLabel: "JPEG · PNG · WebP · PDF · MP4",
    hint: "Provide clear context in the notes field.",
  },
];


/**
 * Single file drop-zone with preview.
 */
function FileDropZone({ accept, acceptLabel, file, onFile, onRemove, hint }) {
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef(null);

  const handleFile = useCallback(
    (f) => {
      const err = validateProofFile(f);
      if (!err) onFile(f);
    },
    [onFile],
  );

  if (file) {
    return (
      <div className="flex items-center gap-3 bg-raised border border-border rounded-xl px-4 py-3">
        <div className="flex-1 min-w-0">
          <p className="font-mono text-sm text-amber truncate">{file.name}</p>
          <p className="font-mono text-xs text-text-muted mt-0.5">
            {(file.size / 1024 / 1024).toFixed(2)} MB · {file.type}
          </p>
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="text-text-muted hover:text-ember transition-colors flex-shrink-0"
        >
          <IconX />
        </button>
      </div>
    );
  }

  return (
    <div>
      <div
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer.files[0];
          if (f) handleFile(f);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onClick={() => inputRef.current?.click()}
        className={[
          "border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all",
          dragOver
            ? "border-amber bg-amber/5"
            : "border-border hover:border-border-bright",
        ].join(" ")}
      >
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept={accept}
          onChange={(e) => {
            if (e.target.files[0]) handleFile(e.target.files[0]);
          }}
        />
        <IconUpload className="w-8 h-8 text-text-muted mx-auto mb-3" />
        <p className="text-text-dim text-sm">Drag & drop or click to select</p>
        <p className="text-text-muted text-xs mt-1">
          {acceptLabel} — max 10 MB
        </p>
      </div>
      {hint && (
        <p className="text-text-muted text-xs mt-2 font-body italic">{hint}</p>
      )}
    </div>
  );
}

/** Progress stepper */
function Stepper({ step, steps }) {
  return (
    <div className="flex items-center gap-0 mb-8">
      {steps.map((s, i) => (
        <div
          key={s}
          className="flex items-center"
          style={{ flex: i < steps.length - 1 ? "1" : "0 0 auto" }}
        >
          <div
            className={[
              "w-7 h-7 rounded-full border-2 flex items-center justify-center font-mono text-xs font-bold transition-all flex-shrink-0",
              i < step
                ? "bg-amber border-amber text-deep"
                : i === step
                ? "bg-amber/10 border-amber text-amber"
                : "bg-transparent border-border text-text-muted",
            ].join(" ")}
          >
            {i < step ? <IconCheck className="w-3.5 h-3.5" /> : i + 1}
          </div>
          {i < steps.length - 1 && (
            <div
              className={[
                "flex-1 h-px mx-2 transition-all",
                i < step ? "bg-amber" : "bg-border",
              ].join(" ")}
            />
          )}
        </div>
      ))}
    </div>
  );
}


/**
 * ProofBundleBuilder
 *
 * @param {object} props
 * @param {string} props.proposalId - Proposal ID to anchor the proof against
 * @param {(result: { cid: string, contentHash: string }) => void} [props.onComplete]
 */
export default function ProofBundleBuilder({ proposalId, onComplete }) {
  const [step, setStep] = useState(0);
  const [proofType, setProofType] = useState(null);
  const [files, setFiles] = useState([]); // [{ file, note }]
  const [bundleNote, setBundleNote] = useState("");
  const [uploadedBundle, setUploadedBundle] = useState(null); // { cid, contentHash }
  const [fileErrors, setFileErrors] = useState([]);

  const {
    anchor,
    status: anchorStatus,
    txHash,
    error: anchorError,
    reset: resetAnchor,
  } = useProofAnchor(proposalId);

  const STEPS = ["Type", "Evidence", "Review", "Anchor"];

  const selectedType = PROOF_TYPES.find((t) => t.id === proofType);

  const addFile = useCallback((f, idx) => {
    setFiles((prev) => {
      const next = [...prev];
      next[idx] = { file: f, note: prev[idx]?.note ?? "" };
      return next;
    });
    setFileErrors((prev) => {
      const next = [...prev];
      next[idx] = null;
      return next;
    });
  }, []);

  const removeFile = useCallback((idx) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
    setFileErrors((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const addSlot = useCallback(() => {
    setFiles((prev) => [...prev, null]);
  }, []);

  const setFileNote = useCallback((idx, note) => {
    setFiles((prev) => {
      const next = [...prev];
      if (next[idx]) next[idx] = { ...next[idx], note };
      return next;
    });
  }, []);

  const uploadMutation = useMutation({
    mutationFn: async () => {
      // First upload each file individually to get CIDs
      const evidenceItems = [];
      for (const entry of files) {
        if (!entry?.file) continue;
        const result = await proofsApi.uploadFile(entry.file, {
          proposalId: proposalId ?? "",
          campaignId: "",
        });
        evidenceItems.push({
          cid: result?.data?.cid,
          contentHash: result?.data?.contentHash,
          fileName: entry.file.name,
          mimeType: entry.file.type,
          sizeBytes: entry.file.size,
          note: entry.note ?? "",
        });
      }

      // Then upload the proof bundle JSON
      const bundleResult = await proofsApi.uploadBundle({
        proposalId: proposalId ?? "",
        evidence: evidenceItems,
        metadata: {
          proofType: proofType,
          bundleNote,
          evidenceCount: evidenceItems.length,
        },
      });
      return bundleResult?.data;
    },
    onSuccess: (data) => {
      setUploadedBundle(data);
    },
  });

  const handleAnchor = useCallback(async () => {
    if (!uploadedBundle) return;
    resetAnchor();
    const rec = await anchor(uploadedBundle.cid, uploadedBundle.contentHash);
    if (rec) {
      onComplete?.({
        cid: uploadedBundle.cid,
        contentHash: uploadedBundle.contentHash,
      });
    }
  }, [uploadedBundle, anchor, resetAnchor, onComplete]);

  const validFiles = files.filter((f) => f?.file != null);
  const canProceedToReview = validFiles.length > 0;
  const canUploadBundle = canProceedToReview && !!proposalId;

  return (
    <div className="space-y-2">
      <Stepper step={step} steps={STEPS} />

      <AnimatePresence mode="wait">
        {step === 0 && (
          <motion.div
            key="step-type"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.2 }}
            className="space-y-4"
          >
            <div>
              <h3 className="font-display text-lg font-bold text-text mb-1">
                Select Proof Type
              </h3>
              <p className="text-text-muted text-sm">
                Choose the category that best matches your evidence.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {PROOF_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setProofType(t.id)}
                  className={[
                    "text-left p-4 rounded-xl border-2 transition-all",
                    proofType === t.id
                      ? `border-${t.color} bg-${t.color}/5`
                      : "border-border hover:border-border-bright bg-raised",
                  ].join(" ")}
                >
                  <t.icon
                    className={`w-5 h-5 mb-2 text-${
                      proofType === t.id ? t.color : "text-muted"
                    }`}
                  />
                  <p
                    className={`font-semibold text-sm ${
                      proofType === t.id ? `text-${t.color}` : "text-text"
                    }`}
                  >
                    {t.label}
                  </p>
                  <p className="text-text-muted text-xs mt-1 font-body leading-snug">
                    {t.description}
                  </p>
                </button>
              ))}
            </div>
            <Button
              variant="amber"
              className="w-full"
              disabled={!proofType}
              onClick={() => setStep(1)}
            >
              Continue
            </Button>
          </motion.div>
        )}

        {step === 1 && selectedType && (
          <motion.div
            key="step-upload"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.2 }}
            className="space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-text mb-0.5">
                  Upload {selectedType.label}
                </h3>
                <p className="text-text-muted text-sm">
                  {selectedType.acceptLabel} accepted
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep(0)}
                className="text-text-muted hover:text-text text-xs font-mono"
              >
                Change type
              </button>
            </div>

            <div className="space-y-3">
              {(files.length === 0 ? [null] : files).map((entry, idx) => (
                <div key={idx}>
                  <FileDropZone
                    accept={selectedType.accept}
                    acceptLabel={selectedType.acceptLabel}
                    hint={idx === 0 ? selectedType.hint : undefined}
                    file={entry?.file ?? null}
                    onFile={(f) => addFile(f, idx)}
                    onRemove={() => removeFile(idx)}
                  />
                  {entry?.file && (
                    <input
                      type="text"
                      placeholder="Brief note about this file (optional)"
                      value={entry.note ?? ""}
                      onChange={(e) => setFileNote(idx, e.target.value)}
                      maxLength={200}
                      className="w-full mt-2 bg-raised border border-border rounded-lg px-3 py-2 text-text text-sm placeholder:text-text-muted focus:border-amber/50 focus:outline-none font-body"
                    />
                  )}
                  {fileErrors[idx] && (
                    <p className="text-ember text-xs font-mono mt-1">
                      {fileErrors[idx]}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {validFiles.length > 0 && validFiles.length < 5 && (
              <button
                type="button"
                onClick={addSlot}
                className="text-amber text-xs font-mono hover:underline"
              >
                + Add another file
              </button>
            )}

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setStep(0)}
              >
                Back
              </Button>
              <Button
                variant="amber"
                className="flex-1"
                disabled={!canProceedToReview}
                onClick={() => setStep(2)}
              >
                Review ({validFiles.length} file
                {validFiles.length !== 1 ? "s" : ""})
              </Button>
            </div>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div
            key="step-review"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.2 }}
            className="space-y-4"
          >
            <div>
              <h3 className="font-display text-lg font-bold text-text mb-1">
                Review Evidence Bundle
              </h3>
              <p className="text-text-muted text-sm">
                Confirm your files and add a summary before uploading to IPFS.
              </p>
            </div>

            <div className="space-y-2">
              {validFiles.map((entry, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3 bg-raised border border-border rounded-xl px-4 py-3"
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-mono text-sm text-amber truncate">
                      {entry.file.name}
                    </p>
                    <div className="flex items-center gap-3 mt-0.5">
                      <p className="font-mono text-xs text-text-muted">
                        {(entry.file.size / 1024 / 1024).toFixed(2)} MB
                      </p>
                      {entry.note && (
                        <p className="text-text-muted text-xs truncate font-body italic">
                          {entry.note}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="font-mono text-xs text-success border border-success/30 rounded px-2 py-0.5 flex-shrink-0">
                    {entry.file.type.split("/")[1].toUpperCase()}
                  </span>
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-mono text-text-muted uppercase tracking-widest mb-1.5">
                Bundle Summary
              </label>
              <textarea
                value={bundleNote}
                onChange={(e) => setBundleNote(e.target.value)}
                placeholder="Describe the overall evidence — location, date, expenditure context…"
                rows={3}
                maxLength={1000}
                className="w-full bg-raised border border-border rounded-lg px-3 py-2 text-text text-sm placeholder:text-text-muted focus:border-amber/50 focus:outline-none resize-none font-body"
              />
            </div>

            {/* Proposal ID note */}
            {!proposalId && (
              <div className="bg-amber/5 border border-amber/30 rounded-xl px-4 py-3">
                <p className="text-amber text-xs font-mono">
                  No proposalId provided. The bundle will be uploaded but cannot
                  be anchored on-chain until a proposal is created.
                </p>
              </div>
            )}

            {uploadMutation.isSuccess && uploadedBundle && (
              <div className="bg-success/5 border border-success/20 rounded-xl px-4 py-3 space-y-1">
                <div className="flex items-center gap-2">
                  <IconCheck className="w-4 h-4 text-success flex-shrink-0" />
                  <span className="text-success font-mono text-sm font-semibold">
                    Bundle uploaded to IPFS
                  </span>
                </div>
                <p className="font-mono text-xs text-text-muted break-all">
                  CID: {uploadedBundle.cid}
                </p>
                <p className="font-mono text-xs text-text-muted break-all">
                  Hash: {uploadedBundle.contentHash}
                </p>
              </div>
            )}

            {uploadMutation.isError && (
              <p className="text-ember text-xs font-mono">
                {uploadMutation.error?.message}
              </p>
            )}

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setStep(1)}
              >
                Back
              </Button>
              {uploadedBundle ? (
                <Button
                  variant="cyan"
                  className="flex-1"
                  onClick={() => setStep(3)}
                >
                  Anchor On-Chain
                </Button>
              ) : (
                <Button
                  variant="amber"
                  className="flex-1"
                  loading={uploadMutation.isPending}
                  disabled={!canUploadBundle}
                  onClick={() => uploadMutation.mutate()}
                >
                  <IconUpload className="w-4 h-4" />
                  Upload to IPFS
                </Button>
              )}
            </div>
          </motion.div>
        )}

        {step === 3 && uploadedBundle && (
          <motion.div
            key="step-anchor"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.2 }}
            className="space-y-5"
          >
            <div>
              <h3 className="font-display text-lg font-bold text-text mb-1">
                Anchor Proof On-Chain
              </h3>
              <p className="text-text-muted text-sm">
                Write the IPFS CID and content hash to ProofRegistry. This is
                immutable — once anchored it cannot be changed.
              </p>
            </div>

            <div className="bg-raised border border-border rounded-xl p-4 space-y-2 font-mono text-xs">
              <div>
                <p className="text-text-muted uppercase tracking-widest mb-0.5">
                  IPFS CID
                </p>
                <p className="text-cyan break-all">{uploadedBundle.cid}</p>
              </div>
              <div>
                <p className="text-text-muted uppercase tracking-widest mb-0.5">
                  Content Hash (bytes32)
                </p>
                <p className="text-amber break-all">
                  {uploadedBundle.contentHash}
                </p>
              </div>
              {proposalId && (
                <div>
                  <p className="text-text-muted uppercase tracking-widest mb-0.5">
                    Proposal ID
                  </p>
                  <p className="text-text break-all">{proposalId}</p>
                </div>
              )}
            </div>

            {/* Security notice */}
            <div className="bg-cyan/5 border border-cyan/20 rounded-xl px-4 py-3">
              <p className="text-cyan text-xs font-body">
                Your wallet must be SSI-verified to anchor a proof. The
                transaction calls{" "}
                <code className="font-mono bg-raised px-1 rounded">
                  ProofRegistry.anchorProof()
                </code>{" "}
                and costs a small amount of MATIC for gas.
              </p>
            </div>

            {anchorStatus !== "idle" && (
              <TxStatus
                status={anchorStatus}
                txHash={txHash}
                error={anchorError}
              />
            )}

            {anchorStatus === "success" ? (
              <div className="bg-success/5 border border-success/20 rounded-xl px-4 py-4 text-center">
                <IconCheck className="w-8 h-8 text-success mx-auto mb-2" />
                <p className="text-success font-semibold font-body">
                  Proof anchored on-chain.
                </p>
                <p className="text-text-muted text-xs mt-1">
                  DAO members can now verify this proof before voting.
                </p>
                {onComplete && (
                  <div className="flex items-center gap-2 mt-3 justify-center">
                    <IconLink className="w-3.5 h-3.5 text-cyan" />
                    <span className="text-cyan text-xs font-mono">
                      CID: {shortHash(uploadedBundle.cid, 10)}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setStep(2)}
                >
                  Back
                </Button>
                <Button
                  variant="cyan"
                  className="flex-1"
                  loading={
                    anchorStatus === "pending" || anchorStatus === "mining"
                  }
                  disabled={!proposalId}
                  onClick={handleAnchor}
                >
                  Sign & Anchor
                </Button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
