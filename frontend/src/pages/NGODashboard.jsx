/**
 * NGODashboard.jsx — SSI-verified NGO workspace.
 *
 * Tabs:
 *  1. Create Campaign  — propose a new disaster campaign via DAO governance
 *  2. Propose Release  — upload evidence, anchor proof, submit release proposal
 *  3. History          — past fund releases by this NGO
 *
 * Flow:
 *   NGO registers (SSI) → creates campaign proposal → voters approve →
 *   donations accumulate → NGO does work → uploads proof (photos/invoices) →
 *   proposes fund release → voters approve → Timelock executes release
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { parseEther } from "ethers";
import { useWallet } from "../context/WalletContext";
import { useAuth } from "../context/AuthContext";
import {
  releases as releasesApi,
  identity as identityApi,
  proofs as proofsApi,
} from "../lib/api";
import {
  useCreateCampaignProposal,
  useCreateReleaseProposal,
} from "../hooks/useProposals";
import { useProofAnchor } from "../hooks/useProofAnchor";
import { shortHash, formatDatetime, formatMatic } from "../lib/formatters";
import Button from "../components/common/Button";
import Card from "../components/common/Card";
import Badge from "../components/common/Badge";
import Spinner from "../components/common/Spinner";
import ScrollReveal from "../components/common/ScrollReveal";
import TxStatus from "../components/common/TxStatus";

// ─── Icons ───────────────────────────────────────────────────────────────────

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
function IconLock({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      viewBox="0 0 24 24"
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 018 0v4" strokeLinecap="round" />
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

// ─── Create Campaign Tab ──────────────────────────────────────────────────────

function CreateCampaignTab({ isVerified }) {
  const [tag, setTag] = useState("");
  const { createProposal, status, txHash, error, reset } =
    useCreateCampaignProposal();

  const busy = status === "pending" || status === "mining";
  const done = status === "success";

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!tag.trim()) return;
    await createProposal(tag);
  };

  if (done) {
    return (
      <Card className="p-8 text-center border-success/30 bg-success/5">
        <div className="w-14 h-14 rounded-full bg-success/10 border border-success/30 flex items-center justify-center mx-auto mb-4">
          <IconCheck className="w-7 h-7 text-success" />
        </div>
        <h3 className="font-display text-2xl font-bold text-success mb-2">
          PROPOSAL SUBMITTED
        </h3>
        <p className="text-text-muted text-sm mb-2">
          Campaign proposal is live. DAO members can now vote.
        </p>
        <TxStatus status={status} txHash={txHash} />
        <Button
          variant="outline"
          className="mt-5 w-full max-w-xs mx-auto"
          onClick={() => {
            reset();
            setTag("");
          }}
        >
          Create Another
        </Button>
      </Card>
    );
  }

  return (
    <div className="grid md:grid-cols-[1fr_320px] gap-6 items-start">
      <Card className="p-6">
        <h2 className="font-display text-xl font-bold text-text mb-1">
          New Disaster Campaign
        </h2>
        <p className="text-text-muted text-sm mb-5">
          Submit a DAO governance proposal to create a new fundraising campaign.
          Once the proposal passes, donations open automatically.
        </p>

        {!isVerified && (
          <div className="bg-amber/5 border border-amber/30 rounded-xl p-4 mb-5 text-sm text-amber">
            Your wallet is not SSI-verified. You need to be registered as an NGO
            to create proposals.
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-mono text-text-muted uppercase tracking-widest mb-1.5">
              Disaster Tag / Campaign Name
            </label>
            <input
              type="text"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="e.g. Manipur Earthquake Fund"
              disabled={!isVerified || busy}
              className="w-full bg-raised border border-border rounded-lg px-3 py-2.5 text-text text-sm placeholder:text-text-muted focus:border-amber/50 focus:outline-none transition-colors disabled:opacity-50"
            />
          </div>

          {error && <p className="text-ember text-xs font-mono">{error}</p>}

          <Button
            type="submit"
            variant="amber"
            className="w-full"
            loading={busy}
            disabled={!isVerified || !tag.trim()}
          >
            Submit Campaign Proposal
          </Button>

          <TxStatus status={status} txHash={txHash} error={error} />
        </form>
      </Card>

      <Card className="p-5 bg-amber/5 border-amber/20">
        <h3 className="font-display font-semibold text-amber mb-3">
          How It Works
        </h3>
        <ol className="space-y-2.5 text-sm text-text-muted list-decimal list-inside">
          <li>Submit a campaign creation proposal</li>
          <li>DAO members vote (5-block period on localhost)</li>
          <li>If passed, queue and execute via Timelock</li>
          <li>Campaign opens for donations immediately</li>
          <li>Funds are held in escrow until proof is verified</li>
        </ol>
      </Card>
    </div>
  );
}

// ─── Propose Release Tab ──────────────────────────────────────────────────────

const RELEASE_STEPS = ["Details", "Upload Evidence", "Submit"];

function ProposeReleaseTab({ address, isVerified }) {
  const queryClient = useQueryClient();

  const [form, setForm] = useState({
    campaignId: "",
    amountEth: "",
    beneficiary: address ?? "",
    description: "",
  });
  const [files, setFiles] = useState([]);
  const [step, setStep] = useState(0);

  const [ipfsResult, setIpfsResult] = useState(null);
  const [anchorDone, setAnchorDone] = useState(false);
  const [proposalDone, setProposalDone] = useState(false);
  const [subStatus, setSubStatus] = useState("");
  const [subError, setSubError] = useState("");

  const [releaseId, setReleaseId] = useState(null);

  const {
    anchor,
    status: anchorStatus,
    txHash: anchorTx,
    reset: anchorReset,
  } = useProofAnchor(releaseId ?? "0");

  const {
    createProposal,
    status: propStatus,
    txHash: propTx,
    reset: propReset,
  } = useCreateReleaseProposal();

  const uploadMut = useMutation({
    mutationFn: async () => {
      if (files.length === 0)
        throw new Error("Upload at least one evidence file.");
      const uploaded = [];
      for (const file of files) {
        const result = await proofsApi.uploadFile(file);
        uploaded.push({
          cid: result.data?.cid ?? result.cid,
          filename: file.name,
          mimeType: file.type,
          size: file.size,
        });
      }
      const bundle = {
        version: "1.0",
        proposalId: releaseId.toString(),
        evidence: uploaded,
        metadata: {
          campaignId: Number(form.campaignId),
          amountEth: form.amountEth,
          beneficiary: form.beneficiary,
          description: form.description,
          submittedAt: new Date().toISOString(),
        },
      };
      const bundleResult = await proofsApi.uploadBundle(bundle);
      return bundleResult.data ?? bundleResult;
    },
    onSuccess: (data) => setIpfsResult(data),
    onError: (err) => setSubError(err.message),
  });

  const handleNext = (e) => {
    e.preventDefault();
    if (!form.campaignId || !form.amountEth || !form.beneficiary) {
      setSubError("Fill all required fields.");
      return;
    }
    setSubError("");
    const rid = Math.floor(Date.now() / 1000);
    setReleaseId(rid);
    setStep(1);
  };

  const handleSubmitAll = async () => {
    setSubError("");
    try {
      setSubStatus("Uploading evidence to IPFS…");
      const ipfs = await uploadMut.mutateAsync();
      const proofHash = ipfs.contentHash;
      const cid = ipfs.cid ?? ipfs.ipfsCid;

      setSubStatus("Anchoring proof on-chain (confirm in MetaMask)…");
      const anchorRec = await anchor(cid, proofHash);
      if (!anchorRec) throw new Error("Proof anchor cancelled or failed.");
      setAnchorDone(true);

      setSubStatus("Creating governance proposal (confirm in MetaMask)…");
      const amountWei = parseEther(form.amountEth).toString();
      const description =
        form.description.trim() ||
        `Release ${form.amountEth} ETH from campaign #${form.campaignId} — release ID ${releaseId}`;

      const propRec = await createProposal({
        campaignId: Number(form.campaignId),
        releaseId,
        beneficiary: form.beneficiary,
        amountWei,
        proofHash,
        description,
      });
      if (!propRec) throw new Error("Proposal creation cancelled or failed.");
      setProposalDone(true);
      setSubStatus("Done!");

      queryClient.invalidateQueries({ queryKey: ["proposals"] });
    } catch (err) {
      setSubError(err.message ?? "An error occurred.");
      setSubStatus("");
    }
  };

  const resetAll = () => {
    setStep(0);
    setForm({
      campaignId: "",
      amountEth: "",
      beneficiary: address ?? "",
      description: "",
    });
    setFiles([]);
    setIpfsResult(null);
    setAnchorDone(false);
    setProposalDone(false);
    setReleaseId(null);
    setSubStatus("");
    setSubError("");
    anchorReset();
    propReset();
  };

  if (proposalDone) {
    return (
      <Card className="p-8 text-center border-success/30 bg-success/5">
        <div className="w-14 h-14 rounded-full bg-success/10 border border-success/30 flex items-center justify-center mx-auto mb-4">
          <IconCheck className="w-7 h-7 text-success" />
        </div>
        <h3 className="font-display text-2xl font-bold text-success mb-2">
          PROPOSAL LIVE
        </h3>
        <p className="text-text-muted text-sm mb-4">
          Proof anchored and governance proposal created. DAO members can now
          vote.
        </p>
        <div className="space-y-2 text-xs font-mono text-left bg-raised border border-border rounded-lg p-4 mb-4">
          {ipfsResult?.cid && (
            <div>
              <span className="text-text-muted">IPFS CID </span>
              <span className="text-cyan break-all">{ipfsResult.cid}</span>
            </div>
          )}
          {anchorTx && (
            <div>
              <span className="text-text-muted">Anchor TX </span>
              <span className="text-amber break-all">{anchorTx}</span>
            </div>
          )}
          {propTx && (
            <div>
              <span className="text-text-muted">Proposal TX </span>
              <span className="text-violet break-all">{propTx}</span>
            </div>
          )}
        </div>
        <Button
          variant="outline"
          className="w-full max-w-xs mx-auto"
          onClick={resetAll}
        >
          New Proposal
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Step indicator */}
      <div className="flex items-center gap-3">
        {RELEASE_STEPS.map((label, i) => (
          <div key={label} className="flex items-center gap-2">
            <div
              className={[
                "w-7 h-7 rounded-full border-2 flex items-center justify-center text-xs font-mono font-bold transition-all",
                i < step
                  ? "bg-success border-success text-deep"
                  : i === step
                  ? "border-amber text-amber"
                  : "border-border text-text-muted",
              ].join(" ")}
            >
              {i < step ? <IconCheck className="w-4 h-4" /> : i + 1}
            </div>
            <span
              className={`text-sm font-body ${
                i === step ? "text-text" : "text-text-muted"
              }`}
            >
              {label}
            </span>
            {i < RELEASE_STEPS.length - 1 && (
              <div
                className={`h-px w-8 ${i < step ? "bg-success" : "bg-border"}`}
              />
            )}
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {step === 0 && (
          <motion.div
            key="details"
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
          >
            <div className="grid md:grid-cols-[1fr_300px] gap-6">
              <Card className="p-6">
                <h2 className="font-display text-xl font-bold text-text mb-1">
                  Release Details
                </h2>
                <p className="text-text-muted text-sm mb-5">
                  Specify which campaign to release funds from, how much, and
                  who receives them.
                </p>

                {!isVerified && (
                  <div className="bg-amber/5 border border-amber/30 rounded-xl p-4 mb-4 text-sm text-amber">
                    SSI verification required to submit release proposals.
                  </div>
                )}

                <form onSubmit={handleNext} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-mono text-text-muted uppercase tracking-widest mb-1.5">
                        Campaign ID *
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={form.campaignId}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, campaignId: e.target.value }))
                        }
                        placeholder="6"
                        required
                        disabled={!isVerified}
                        className="w-full bg-raised border border-border rounded-lg px-3 py-2.5 text-text font-mono text-sm placeholder:text-text-muted focus:border-amber/50 focus:outline-none transition-colors disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-mono text-text-muted uppercase tracking-widest mb-1.5">
                        ETH Amount *
                      </label>
                      <input
                        type="number"
                        step="0.001"
                        min="0.001"
                        value={form.amountEth}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, amountEth: e.target.value }))
                        }
                        placeholder="1.0"
                        required
                        disabled={!isVerified}
                        className="w-full bg-raised border border-border rounded-lg px-3 py-2.5 text-text font-mono text-sm placeholder:text-text-muted focus:border-amber/50 focus:outline-none transition-colors disabled:opacity-50"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-mono text-text-muted uppercase tracking-widest mb-1.5">
                      Beneficiary Address *
                    </label>
                    <input
                      type="text"
                      value={form.beneficiary}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, beneficiary: e.target.value }))
                      }
                      placeholder="0x…"
                      required
                      disabled={!isVerified}
                      className="w-full bg-raised border border-border rounded-lg px-3 py-2.5 text-text font-mono text-sm placeholder:text-text-muted focus:border-amber/50 focus:outline-none transition-colors disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono text-text-muted uppercase tracking-widest mb-1.5">
                      Description (optional)
                    </label>
                    <textarea
                      rows={3}
                      value={form.description}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, description: e.target.value }))
                      }
                      placeholder="Briefly describe the relief work completed…"
                      disabled={!isVerified}
                      className="w-full bg-raised border border-border rounded-lg px-3 py-2.5 text-text text-sm placeholder:text-text-muted focus:border-amber/50 focus:outline-none resize-none transition-colors disabled:opacity-50"
                    />
                  </div>

                  {subError && (
                    <p className="text-ember text-xs font-mono">{subError}</p>
                  )}

                  <Button
                    type="submit"
                    variant="cyan"
                    className="w-full"
                    disabled={!isVerified}
                  >
                    Next: Upload Evidence
                  </Button>
                </form>
              </Card>

              <Card className="p-5 bg-cyan/5 border-cyan/20">
                <h3 className="font-display font-semibold text-cyan mb-3">
                  Accepted Evidence
                </h3>
                <ul className="space-y-2 text-sm text-text-muted">
                  {[
                    "Geo-tagged field photos (JPEG/PNG with GPS EXIF)",
                    "Supplier invoices (PDF)",
                    "Delivery confirmations",
                    "Beneficiary attestations",
                    "Government notifications",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <IconCheck className="w-3.5 h-3.5 text-success flex-shrink-0 mt-0.5" />
                      {item}
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </motion.div>
        )}

        {step === 1 && (
          <motion.div
            key="evidence"
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
          >
            <Card className="p-6">
              <h2 className="font-display text-xl font-bold text-text mb-1">
                Upload Evidence
              </h2>
              <p className="text-text-muted text-sm mb-5">
                Drop photos, invoices, or documents proving the relief work was
                completed.
              </p>

              <label
                className={[
                  "group flex flex-col items-center justify-center w-full h-40 border-2 border-dashed rounded-xl cursor-pointer transition-colors",
                  files.length > 0
                    ? "border-success/50 bg-success/5"
                    : "border-border hover:border-amber/50 hover:bg-amber/5",
                ].join(" ")}
              >
                <IconUpload className="w-8 h-8 text-text-muted group-hover:text-amber mb-2 transition-colors" />
                <p className="text-sm text-text-muted">
                  Drop files here or <span className="text-amber">browse</span>
                </p>
                <p className="text-xs text-text-muted mt-1">
                  JPEG, PNG, PDF up to 10 MB each
                </p>
                <input
                  type="file"
                  className="hidden"
                  multiple
                  accept="image/*,.pdf"
                  onChange={(e) => {
                    const newFiles = Array.from(e.target.files ?? []);
                    setFiles((prev) => {
                      const names = new Set(prev.map((f) => f.name));
                      return [
                        ...prev,
                        ...newFiles.filter((f) => !names.has(f.name)),
                      ];
                    });
                  }}
                />
              </label>

              {files.length > 0 && (
                <ul className="mt-4 space-y-2">
                  {files.map((file) => (
                    <li
                      key={file.name}
                      className="flex items-center gap-3 bg-raised border border-border rounded-lg px-4 py-2.5"
                    >
                      <div className="w-8 h-8 rounded bg-amber/10 border border-amber/20 flex items-center justify-center flex-shrink-0">
                        <span className="text-amber text-xs font-mono uppercase">
                          {file.name.split(".").pop()}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-text truncate">
                          {file.name}
                        </p>
                        <p className="text-xs text-text-muted">
                          {(file.size / 1024).toFixed(1)} KB
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setFiles((prev) =>
                            prev.filter((f) => f.name !== file.name),
                          )
                        }
                        className="text-text-muted hover:text-ember transition-colors"
                      >
                        <IconX />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <p className="text-xs text-text-muted mt-4 font-mono">
                Release ID: <span className="text-amber">{releaseId}</span>
              </p>

              <div className="flex gap-3 mt-6">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setStep(0)}
                >
                  Back
                </Button>
                <Button
                  variant="cyan"
                  className="flex-1"
                  disabled={files.length === 0}
                  onClick={() => setStep(2)}
                >
                  Next: Submit
                </Button>
              </div>
            </Card>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div
            key="submit"
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
          >
            <Card className="p-6">
              <h2 className="font-display text-xl font-bold text-text mb-1">
                Submit
              </h2>
              <p className="text-text-muted text-sm mb-5">
                Three steps: IPFS pin, proof anchor on-chain, and governance
                proposal. You will confirm two MetaMask transactions.
              </p>

              <div className="bg-raised border border-border rounded-xl p-4 space-y-2 text-sm font-mono mb-5">
                <div className="flex justify-between">
                  <span className="text-text-muted">Campaign</span>
                  <span className="text-text">#{form.campaignId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Amount</span>
                  <span className="text-amber">{form.amountEth} ETH</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Beneficiary</span>
                  <span className="text-text">
                    {shortHash(form.beneficiary, 8)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Evidence files</span>
                  <span className="text-text">{files.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Release ID</span>
                  <span className="text-cyan">{releaseId}</span>
                </div>
              </div>

              {(uploadMut.isPending ||
                uploadMut.isSuccess ||
                anchorDone ||
                proposalDone ||
                subStatus) && (
                <div className="space-y-2 mb-5">
                  {[
                    {
                      label: "Pin evidence to IPFS",
                      done: !!ipfsResult,
                      active: uploadMut.isPending,
                    },
                    {
                      label: "Anchor proof on-chain",
                      done: anchorDone,
                      active:
                        anchorStatus === "pending" || anchorStatus === "mining",
                    },
                    {
                      label: "Create governance proposal",
                      done: proposalDone,
                      active:
                        propStatus === "pending" || propStatus === "mining",
                    },
                  ].map(({ label, done, active }) => (
                    <div key={label} className="flex items-center gap-3">
                      {done ? (
                        <div className="w-5 h-5 rounded-full bg-success flex items-center justify-center flex-shrink-0">
                          <IconCheck className="w-3 h-3 text-deep" />
                        </div>
                      ) : active ? (
                        <Spinner size="sm" color="amber" />
                      ) : (
                        <div className="w-5 h-5 rounded-full border-2 border-border flex-shrink-0" />
                      )}
                      <span
                        className={`text-sm ${
                          done
                            ? "text-success"
                            : active
                            ? "text-amber"
                            : "text-text-muted"
                        }`}
                      >
                        {label}
                      </span>
                    </div>
                  ))}
                  {subStatus && !proposalDone && (
                    <p className="text-amber text-xs font-mono pl-8">
                      {subStatus}
                    </p>
                  )}
                </div>
              )}

              {subError && (
                <p className="text-ember text-sm font-mono mb-4 bg-ember/5 border border-ember/20 rounded-lg p-3">
                  {subError}
                </p>
              )}

              <div className="flex gap-3">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setStep(1)}
                  disabled={uploadMut.isPending || anchorDone}
                >
                  Back
                </Button>
                <Button
                  variant="cyan"
                  className="flex-1"
                  loading={
                    uploadMut.isPending ||
                    anchorStatus === "pending" ||
                    anchorStatus === "mining" ||
                    propStatus === "pending" ||
                    propStatus === "mining"
                  }
                  disabled={proposalDone}
                  onClick={handleSubmitAll}
                >
                  Upload, Anchor and Propose
                </Button>
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── History Tab ──────────────────────────────────────────────────────────────

function HistoryTab({ isAuthenticated }) {
  const { data, isLoading } = useQuery({
    queryKey: ["releases"],
    queryFn: () => releasesApi.list({ page: 1, pageSize: 20 }),
    staleTime: 30_000,
    enabled: isAuthenticated,
  });
  const releaseList = data?.data?.releases ?? data?.data ?? [];

  if (!isAuthenticated) {
    return (
      <Card className="p-8 text-center border-dashed">
        <p className="text-text-muted text-sm">
          Sign in to view release history.
        </p>
      </Card>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Spinner size="lg" />
      </div>
    );
  }

  if (releaseList.length === 0) {
    return (
      <Card className="p-8 text-center border-dashed">
        <p className="text-text-muted text-sm">
          No releases yet. Submit a proposal and get it approved by the DAO.
        </p>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      {releaseList.map((r, i) => (
        <div
          key={r.id ?? i}
          className="flex items-center gap-4 px-5 py-4 border-b border-border last:border-b-0"
        >
          <div className="w-9 h-9 rounded-lg bg-success/10 border border-success/20 flex items-center justify-center flex-shrink-0">
            <IconCheck className="w-4 h-4 text-success" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm text-text font-semibold">
              Campaign #{r.campaignId}
            </p>
            <p className="text-xs text-text-muted font-mono">
              {shortHash(r.beneficiary ?? "", 8)} ·{" "}
              {formatDatetime(r.executedAt)}
            </p>
          </div>
          <div className="text-right">
            <p className="font-mono text-amber font-bold text-sm">
              {formatMatic(r.amount)} ETH
            </p>
            <Badge variant="success" dot>
              Released
            </Badge>
          </div>
        </div>
      ))}
    </Card>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function NGODashboard() {
  const { address } = useWallet();
  const { isAuthenticated, isNGO, signing, signIn } = useAuth();
  const [activeTab, setActiveTab] = useState("campaign");

  const { data: identityData } = useQuery({
    queryKey: ["identity", address],
    queryFn: () => identityApi.check(address),
    staleTime: 60_000,
    enabled: Boolean(address && isAuthenticated),
  });
  const reputation = identityData?.data?.reputation ?? null;
  const isVerifiedOnChain = identityData?.data?.isVerified ?? isNGO;

  const TABS = [
    { id: "campaign", label: "Create Campaign" },
    { id: "release", label: "Propose Release" },
    { id: "history", label: "History" },
  ];

  return (
    <div className="rc-page">
      <div className="max-w-4xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="mb-10"
        >
          <span className="font-mono text-xs text-cyan uppercase tracking-widest block mb-2">
            NGO Dashboard
          </span>
          <h1 className="font-display text-5xl font-black text-text">
            OPERATIONS CENTER
          </h1>
          <p className="text-text-muted mt-2">
            Create campaigns, upload field evidence, propose fund releases, and
            track disbursements.
          </p>
        </motion.div>

        <AnimatePresence mode="wait">
          {!address && (
            <motion.div
              key="no-wallet"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <Card className="p-10 text-center border-dashed">
                <IconLock className="w-10 h-10 text-text-muted mx-auto mb-4" />
                <h2 className="font-display text-2xl font-bold text-text mb-2">
                  WALLET REQUIRED
                </h2>
                <p className="text-text-muted text-sm">
                  Connect your MetaMask wallet to access NGO operations.
                </p>
              </Card>
            </motion.div>
          )}

          {address && !isAuthenticated && (
            <motion.div
              key="no-auth"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <Card className="p-10 text-center border-dashed border-cyan/30">
                <div className="w-12 h-12 rounded-full bg-cyan/10 border border-cyan/30 flex items-center justify-center mx-auto mb-4">
                  <IconLock className="w-6 h-6 text-cyan" />
                </div>
                <h2 className="font-display text-2xl font-bold text-text mb-2">
                  SIGN IN REQUIRED
                </h2>
                <p className="text-text-muted text-sm mb-6">
                  Sign in with Ethereum (SIWE) to authenticate as an NGO
                  operator.
                </p>
                <Button variant="cyan" onClick={signIn} loading={signing}>
                  Sign In with Ethereum
                </Button>
              </Card>
            </motion.div>
          )}

          {address && isAuthenticated && (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              {/* Identity status banner */}
              <ScrollReveal amount={0.12}>
                <div
                  className={[
                    "flex items-center gap-3 px-5 py-3 rounded-xl border mb-8",
                    isVerifiedOnChain
                      ? "bg-success/5 border-success/30"
                      : "bg-amber/5 border-amber/30",
                  ].join(" ")}
                >
                  <div
                    className={[
                      "w-8 h-8 rounded-full flex items-center justify-center",
                      isVerifiedOnChain ? "bg-success/10" : "bg-amber/10",
                    ].join(" ")}
                  >
                    <IconCheck
                      className={`w-4 h-4 ${
                        isVerifiedOnChain ? "text-success" : "text-amber"
                      }`}
                    />
                  </div>
                  <div>
                    <p
                      className={`font-semibold text-sm ${
                        isVerifiedOnChain ? "text-success" : "text-amber"
                      }`}
                    >
                      {isVerifiedOnChain
                        ? "SSI Verified NGO"
                        : "Wallet Connected (Unverified)"}
                    </p>
                    <p className="text-text-muted text-xs font-mono">
                      {address}
                    </p>
                  </div>
                  <div className="ml-auto flex items-center gap-4">
                    {reputation && (
                      <div className="text-right">
                        <p className="text-text-muted text-xs font-mono uppercase tracking-widest">
                          Reputation
                        </p>
                        <p className="font-display text-lg font-bold text-amber leading-none">
                          {reputation.score}
                          <span className="text-text-muted text-xs font-body ml-1">
                            / 100
                          </span>
                        </p>
                      </div>
                    )}
                    <Badge
                      variant={isVerifiedOnChain ? "success" : "amber"}
                      dot
                    >
                      {isVerifiedOnChain ? "Verified" : "Pending"}
                    </Badge>
                  </div>
                </div>
              </ScrollReveal>

              {/* Tabs */}
              <ScrollReveal
                className="w-fit mb-6"
                direction="left"
                delay={0.05}
                amount={0.12}
              >
                <div className="flex gap-1 bg-deep border border-border rounded-xl p-1">
                  {TABS.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setActiveTab(t.id)}
                      className={[
                        "px-5 py-2 rounded-lg text-sm font-body transition-all relative",
                        activeTab === t.id
                          ? "text-text"
                          : "text-text-muted hover:text-text-dim",
                      ].join(" ")}
                    >
                      {activeTab === t.id && (
                        <motion.span
                          layoutId="tab-bg"
                          className="absolute inset-0 bg-surface border border-border rounded-lg"
                        />
                      )}
                      <span className="relative z-10">{t.label}</span>
                    </button>
                  ))}
                </div>
              </ScrollReveal>

              <ScrollReveal direction="up" delay={0.08} amount={0.1}>
                <AnimatePresence mode="wait">
                  {activeTab === "campaign" && (
                    <motion.div
                      key="campaign"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                    >
                      <CreateCampaignTab isVerified={isVerifiedOnChain} />
                    </motion.div>
                  )}

                  {activeTab === "release" && (
                    <motion.div
                      key="release"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                    >
                      <ProposeReleaseTab
                        address={address}
                        isVerified={isVerifiedOnChain}
                      />
                    </motion.div>
                  )}

                  {activeTab === "history" && (
                    <motion.div
                      key="history"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                    >
                      <HistoryTab isAuthenticated={isAuthenticated} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </ScrollReveal>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
