"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Button from "@/components/ui/Button";
import InterviewHistoryTimeline from "@/components/ui/InterviewHistoryTimeline";
import OtherInterviewProgressPanel from "@/components/ui/OtherInterviewProgressPanel";
import { AUTH_LINKS } from "@/lib/constants";
import { ApiError, getApiErrorMessage } from "@/lib/auth-api";
import {
  deliverResumeArchive,
  downloadDeliverFiles,
  getRemoteDelivery,
  isRemoteDeliveryTerminal,
  remoteDeliveryUiState,
  remoteDevicesApi,
  type RemoteDelivery,
  type RemoteDevice,
  type ResumeDeliverMode,
} from "@/lib/remote-devices-api";
import {
  deleteInterviewRound,
  findOtherInterviewProgress,
  recordInterviewRound,
  resolveNextInterviewRound,
} from "@/lib/saved-resumes-api";
import type {
  InterviewHistoryEntry,
  InterviewRoundRecordResponse,
  OtherInterviewProgressItem,
} from "@/lib/saved-resumes-types";
import {
  readStoredResumeDownloadMode,
  storeResumeDownloadMode,
} from "@/lib/resume-download-mode";

const Modal = dynamic(() => import("@/components/ui/Modal"), { ssr: false });

const REMOTE_SETTINGS_HREF = `${AUTH_LINKS.dashboard}#remote-computers`;
const REMOTE_POLL_MS = 2500;

export type ResumeDownloadFeedback = {
  tone: "ok" | "err" | "pending";
  text: string;
};

type InterviewPurpose = "round" | "other";

type ResumeDownloadChooserProps = {
  open: boolean;
  archiveId: string | null | undefined;
  onClose: () => void;
  /** Called after Here downloads finish or as Remote delivery status changes. */
  onFeedback?: (feedback: ResumeDownloadFeedback) => void;
  defaultIncludePdf?: boolean;
  defaultIncludeDocx?: boolean;
  title?: string;
  /**
   * When set, show Round N / Other before download (Saved Resumes interview history).
   * Omit for generate/apply flows that are not archive-history aware.
   */
  showInterviewOptions?: boolean;
  bidAt?: string;
  interviewHistory?: InterviewHistoryEntry[];
  nextInterviewRound?: number;
  /** Company used by Find Other Progress (same-company peer search). */
  companyName?: string;
  /**
   * Super Admin only: show “Find Other Progress” (cross-profile company search).
   * Omit on profile Saved Resumes / generate flows.
   */
  showFindOtherProgress?: boolean;
  /** Fired after a successful Round POST so the parent can update list state. */
  onInterviewHistoryUpdated?: (update: InterviewRoundRecordResponse) => void;
};

export default function ResumeDownloadChooser({
  open,
  archiveId,
  onClose,
  onFeedback,
  defaultIncludePdf = true,
  defaultIncludeDocx = false,
  title = "Download resume",
  showInterviewOptions = false,
  bidAt = "",
  interviewHistory = [],
  nextInterviewRound,
  companyName = "",
  showFindOtherProgress = false,
  onInterviewHistoryUpdated,
}: ResumeDownloadChooserProps) {
  const [mode, setMode] = useState<ResumeDeliverMode>(
    () => readStoredResumeDownloadMode() ?? "here"
  );
  const [interviewPurpose, setInterviewPurpose] = useState<InterviewPurpose | null>(null);
  const [includePdf, setIncludePdf] = useState(defaultIncludePdf);
  const [includeDocx, setIncludeDocx] = useState(defaultIncludeDocx);
  const [devices, setDevices] = useState<RemoteDevice[]>([]);
  const [deviceId, setDeviceId] = useState("");
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingRound, setDeletingRound] = useState<number | null>(null);
  const [error, setError] = useState("");

  const [tracking, setTracking] = useState<RemoteDelivery | null>(null);
  const [pollError, setPollError] = useState("");
  const [otherProgressOpen, setOtherProgressOpen] = useState(false);
  const [otherProgressLoading, setOtherProgressLoading] = useState(false);
  const [otherProgressError, setOtherProgressError] = useState("");
  const [otherProgressItems, setOtherProgressItems] = useState<OtherInterviewProgressItem[]>(
    []
  );
  const [otherProgressCompany, setOtherProgressCompany] = useState("");
  const pollStopRef = useRef(false);
  const wasOpenRef = useRef(false);
  const userChoseModeRef = useRef(false);
  const lastFeedbackRef = useRef<ResumeDownloadFeedback | null>(null);
  const onFeedbackRef = useRef(onFeedback);
  onFeedbackRef.current = onFeedback;

  const canFindOtherProgress = showFindOtherProgress && Boolean(companyName.trim());

  const activeDevices = useMemo(
    () => devices.filter((d) => !d.revokedAt),
    [devices]
  );

  const defaultDeviceId = useMemo(() => {
    const preferred = activeDevices.find((d) => d.isDefault) ?? activeDevices[0];
    return preferred?.id ?? "";
  }, [activeDevices]);

  const trackingUi = tracking ? remoteDeliveryUiState(tracking) : null;
  const trackingDone = tracking ? isRemoteDeliveryTerminal(tracking) : false;
  const nextRound = resolveNextInterviewRound(interviewHistory, nextInterviewRound);

  const loadDevices = useCallback(async (): Promise<RemoteDevice[]> => {
    setLoadingDevices(true);
    setError("");
    try {
      const items = await remoteDevicesApi.list();
      const active = items.filter((d) => !d.revokedAt);
      setDevices(active);
      return active;
    } catch (err) {
      setDevices([]);
      setError(getApiErrorMessage(err, "Could not load remote computers."));
      return [];
    } finally {
      setLoadingDevices(false);
    }
  }, []);

  // Only reset when the modal opens (false → true), not on every parent re-render.
  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    const justClosed = !open && wasOpenRef.current;
    wasOpenRef.current = open;

    if (justClosed) {
      pollStopRef.current = true;
      lastFeedbackRef.current = null;
      setTracking(null);
      setPollError("");
      setSubmitting(false);
      setError("");
      setOtherProgressOpen(false);
      setOtherProgressLoading(false);
      setOtherProgressError("");
      setOtherProgressItems([]);
      setOtherProgressCompany("");
      return;
    }

    if (!justOpened) return;

    pollStopRef.current = false;
    lastFeedbackRef.current = null;
    userChoseModeRef.current = false;
    const storedMode = readStoredResumeDownloadMode();
    setMode(storedMode ?? "here");
    setInterviewPurpose(null);
    setIncludePdf(defaultIncludePdf);
    setIncludeDocx(defaultIncludeDocx);
    setError("");
    setSubmitting(false);
    setDeletingRound(null);
    setTracking(null);
    setPollError("");
    setOtherProgressOpen(false);
    setOtherProgressLoading(false);
    setOtherProgressError("");
    setOtherProgressItems([]);
    setOtherProgressCompany("");
    void loadDevices().then((active) => {
      // First visit with a registered computer still prefers remote.
      // A previously chosen location stays the default on later opens.
      if (
        !storedMode &&
        !userChoseModeRef.current &&
        !pollStopRef.current &&
        wasOpenRef.current &&
        active.length > 0
      ) {
        setMode("remote");
      }
    });
  }, [open, defaultIncludePdf, defaultIncludeDocx, loadDevices]);

  useEffect(() => {
    if (!open || tracking) return;
    setDeviceId((current) => {
      if (current && activeDevices.some((d) => d.id === current)) return current;
      return defaultDeviceId;
    });
  }, [open, tracking, activeDevices, defaultDeviceId]);

  useEffect(() => {
    if (!open || !tracking?.deliveryId || trackingDone) return;

    pollStopRef.current = false;
    let cancelled = false;
    let timer: number | null = null;
    let consecutiveFailures = 0;
    const deliveryId = tracking.deliveryId;

    const tick = async () => {
      if (cancelled || pollStopRef.current) return;
      try {
        const next = await getRemoteDelivery(deliveryId);
        if (cancelled || pollStopRef.current) return;
        consecutiveFailures = 0;
        setPollError("");

        setTracking((prev) => {
          const unchanged =
            !!prev &&
            prev.status === next.status &&
            prev.message === next.message &&
            prev.error === next.error &&
            prev.isTerminal === next.isTerminal &&
            prev.isSuccess === next.isSuccess &&
            prev.deviceName === next.deviceName;
          return unchanged ? prev : next;
        });

        // Publish feedback outside setState; skip identical copy.
        const ui = remoteDeliveryUiState(next);
        const text = ui.detail || ui.headline;
        const tone = ui.tone === "pending" ? "pending" : ui.tone;
        const last = lastFeedbackRef.current;
        if (!last || last.tone !== tone || last.text !== text) {
          lastFeedbackRef.current = { tone, text };
          onFeedbackRef.current?.({ tone, text });
        }

        if (isRemoteDeliveryTerminal(next)) return;
      } catch (err) {
        if (cancelled || pollStopRef.current) return;
        // Ignore abort noise from effect cleanup / navigation.
        if ((err as Error)?.name === "AbortError") {
          // keep going
        } else {
          consecutiveFailures += 1;
          // Only surface after repeated failures so a single CORS/network blip
          // doesn't look like the remote download failed.
          if (consecutiveFailures >= 2) {
            setPollError(getApiErrorMessage(err, "Could not refresh delivery status."));
          }
        }
      }
      if (cancelled || pollStopRef.current) return;
      timer = window.setTimeout(() => {
        void tick();
      }, REMOTE_POLL_MS);
    };

    // First poll immediately so claimed/delivered shows without an extra delay.
    void tick();

    return () => {
      cancelled = true;
      if (timer != null) window.clearTimeout(timer);
    };
  }, [open, tracking?.deliveryId, trackingDone]);

  function handleClose() {
    pollStopRef.current = true;
    onClose();
  }

  async function handleFindOtherProgress() {
    const company = companyName.trim();
    if (!company || otherProgressLoading || submitting || tracking) return;

    setOtherProgressOpen(true);
    setOtherProgressLoading(true);
    setOtherProgressError("");
    setOtherProgressItems([]);
    setOtherProgressCompany(company);

    try {
      const result = await findOtherInterviewProgress({
        companyName: company,
        excludeArchiveId: archiveId?.trim() || undefined,
      });
      setOtherProgressItems(result.items);
      setOtherProgressCompany(result.companyName || company);
    } catch (err) {
      setOtherProgressError(
        getApiErrorMessage(err, "Could not find other interview progress.")
      );
    } finally {
      setOtherProgressLoading(false);
    }
  }

  async function handleDeleteRound(round: number) {
    const id = archiveId?.trim();
    if (!id || submitting || deletingRound !== null || tracking) return;

    const confirmed = window.confirm(
      `Remove Round ${round} from interview history? This cannot be undone.`
    );
    if (!confirmed) return;

    setDeletingRound(round);
    setError("");
    try {
      const updated = await deleteInterviewRound(id, round);
      onInterviewHistoryUpdated?.(updated);
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not remove interview round."));
    } finally {
      setDeletingRound(null);
    }
  }

  async function handleSubmit() {
    const id = archiveId?.trim();
    if (!id || submitting || deletingRound !== null || tracking) return;

    if (showInterviewOptions && !interviewPurpose) {
      setError("Select Round or Other before downloading.");
      return;
    }

    if (!includePdf && !includeDocx) {
      setError("Select at least one format (PDF or DOCX).");
      return;
    }

    if (mode === "remote" && activeDevices.length === 0) {
      setError("Add a remote computer in settings before using remote download.");
      return;
    }

    setSubmitting(true);
    setError("");
    setPollError("");

    try {
      // Round N: record interview history before delivering files.
      // Other: download only (do not POST).
      if (showInterviewOptions && interviewPurpose === "round") {
        const recorded = await recordInterviewRound(id, "round");
        onInterviewHistoryUpdated?.(recorded);
      }

      const result = await deliverResumeArchive(id, {
        mode,
        deviceId: mode === "remote" ? deviceId || undefined : undefined,
        includePdf,
        includeDocx,
      });

      if (result.mode === "here") {
        await downloadDeliverFiles(result);
        onFeedback?.({ tone: "ok", text: "Download started on this device." });
        handleClose();
        return;
      }

      if (!result.deliveryId) {
        throw new ApiError("Backend did not return a delivery id.", 502);
      }

      // 202 is queued — not finished. Track until isTerminal.
      const initial: RemoteDelivery = {
        deliveryId: result.deliveryId,
        deviceId: result.deviceId,
        deviceName: result.deviceName || "remote computer",
        archiveId: result.archiveId || id,
        status: result.status || "pending",
        message:
          result.message ||
          `Queued for ${result.deviceName || "remote computer"} — waiting for the remote computer agent to pick up`,
        isTerminal: result.isTerminal ?? false,
        isSuccess: result.isSuccess ?? false,
        expiresAt: result.expiresAt ?? null,
      };

      setTracking(initial);
      const ui = remoteDeliveryUiState(initial);
      const feedback = {
        tone: "pending" as const,
        text: ui.detail || ui.headline,
      };
      lastFeedbackRef.current = feedback;
      onFeedback?.(feedback);
    } catch (err) {
      if (err instanceof ApiError && err.status === 422 && mode === "remote") {
        setError("No remote computer registered. Add one in settings, then try again.");
        return;
      }
      setError(getApiErrorMessage(err, "Could not deliver resume."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={otherProgressOpen ? "Other interview progress" : title}
      className={otherProgressOpen ? "max-w-xl" : "max-w-lg"}
      priority
    >
      <div className="space-y-5 px-6 py-5">
        {tracking && trackingUi ? (
          <RemoteDeliveryStatusPanel
            delivery={tracking}
            ui={trackingUi}
            pollError={pollError}
            onDone={handleClose}
            onClose={handleClose}
          />
        ) : otherProgressOpen ? (
          <OtherInterviewProgressPanel
            companyName={otherProgressCompany || companyName}
            loading={otherProgressLoading}
            error={otherProgressError}
            items={otherProgressItems}
            onBack={() => {
              setOtherProgressOpen(false);
              setOtherProgressError("");
            }}
          />
        ) : (
          <>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Choose where this archived resume should go.
            </p>

            {showInterviewOptions ? (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-white/[0.03]">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Interview history
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={submitting || deletingRound !== null}
                    onClick={() => setInterviewPurpose("round")}
                    aria-pressed={interviewPurpose === "round"}
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${
                      interviewPurpose === "round"
                        ? "border-orange-400 bg-orange-50 text-orange-950 shadow-sm dark:border-orange-400/50 dark:bg-orange-500/15 dark:text-orange-50"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-white/10 dark:bg-transparent dark:text-slate-200"
                    }`}
                  >
                    <span className="block text-sm font-semibold">Round {nextRound}</span>
                    <span className="mt-0.5 block text-[11px] opacity-70">
                      Record Round {nextRound}, then download
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={submitting || deletingRound !== null}
                    onClick={() => setInterviewPurpose("other")}
                    aria-pressed={interviewPurpose === "other"}
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${
                      interviewPurpose === "other"
                        ? "border-orange-400 bg-orange-50 text-orange-950 shadow-sm dark:border-orange-400/50 dark:bg-orange-500/15 dark:text-orange-50"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-white/10 dark:bg-transparent dark:text-slate-200"
                    }`}
                  >
                    <span className="block text-sm font-semibold">Other</span>
                    <span className="mt-0.5 block text-[11px] opacity-70">
                      Download only — no round recorded
                    </span>
                  </button>
                </div>
                {!interviewPurpose ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Select Round or Other to enable download.
                  </p>
                ) : null}
                {bidAt ? (
                  <InterviewHistoryTimeline
                    bidAt={bidAt}
                    interviewHistory={interviewHistory}
                    nextInterviewRound={nextRound}
                    onDeleteRound={(round) => void handleDeleteRound(round)}
                    deletingRound={deletingRound}
                    deleteDisabled={submitting}
                  />
                ) : null}
              </div>
            ) : null}

            <div className="space-y-2">
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 dark:border-white/10">
                <input
                  type="radio"
                  name="resume-download-mode"
                  className="mt-1"
                  checked={mode === "here"}
                  onChange={() => {
                    userChoseModeRef.current = true;
                    setMode("here");
                    storeResumeDownloadMode("here");
                  }}
                  disabled={submitting}
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-900 dark:text-white">
                    Here download
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                    Save on this browser / device (current behavior).
                  </span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 dark:border-white/10">
                <input
                  type="radio"
                  name="resume-download-mode"
                  className="mt-1"
                  checked={mode === "remote"}
                  onChange={() => {
                    userChoseModeRef.current = true;
                    setMode("remote");
                    storeResumeDownloadMode("remote");
                  }}
                  disabled={submitting}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-900 dark:text-white">
                    Remote computer download
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                    Queue delivery to a registered PC running remote-agent. No click needed on that
                    PC.
                  </span>

                  {mode === "remote" ? (
                    <div className="mt-3 space-y-2">
                      {loadingDevices ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400">Loading devices…</p>
                      ) : activeDevices.length === 0 ? (
                        <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                          No remote computers yet.{" "}
                          <Link
                            href={REMOTE_SETTINGS_HREF}
                            className="font-semibold underline-offset-2 hover:underline"
                            onClick={handleClose}
                          >
                            Add a remote computer
                          </Link>
                        </div>
                      ) : (
                        <div>
                          <label
                            htmlFor="remote-device-select"
                            className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400"
                          >
                            Device
                          </label>
                          <select
                            id="remote-device-select"
                            value={deviceId}
                            onChange={(e) => setDeviceId(e.target.value)}
                            disabled={submitting}
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
                          >
                            {activeDevices.map((device) => (
                              <option key={device.id} value={device.id}>
                                {device.name}
                                {device.isDefault ? " (default)" : ""}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  ) : null}
                </span>
              </label>
            </div>

            <div className="flex flex-wrap gap-4">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={includePdf}
                  onChange={(e) => setIncludePdf(e.target.checked)}
                  disabled={submitting}
                />
                PDF
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={includeDocx}
                  onChange={(e) => setIncludeDocx(e.target.checked)}
                  disabled={submitting}
                />
                DOCX
              </label>
            </div>

            {error ? (
              <div
                className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
                role="alert"
              >
                {error}
                {error.toLowerCase().includes("remote computer") ? (
                  <div className="mt-2">
                    <Link
                      href={REMOTE_SETTINGS_HREF}
                      className="font-semibold underline-offset-2 hover:underline"
                      onClick={handleClose}
                    >
                      Open remote computer settings
                    </Link>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={
                  submitting ||
                  deletingRound !== null ||
                  !archiveId?.trim() ||
                  (showInterviewOptions && !interviewPurpose) ||
                  (mode === "remote" && activeDevices.length === 0)
                }
                onClick={() => void handleSubmit()}
              >
                {submitting
                  ? mode === "remote"
                    ? "Queuing…"
                    : "Downloading…"
                  : mode === "remote"
                    ? "Send to remote"
                    : "Download here"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleClose}
                disabled={submitting}
              >
                Cancel
              </Button>
            </div>

            {canFindOtherProgress ? (
              <div className="border-t border-slate-200 pt-4 dark:border-white/10">
                <button
                  type="button"
                  disabled={submitting || deletingRound !== null || otherProgressLoading}
                  onClick={() => void handleFindOtherProgress()}
                  className="w-full rounded-xl border border-orange-200/80 bg-gradient-to-br from-white via-orange-50/50 to-amber-50/40 px-4 py-3 text-left transition hover:border-orange-300 hover:from-orange-50/80 disabled:cursor-not-allowed disabled:opacity-50 dark:border-orange-500/20 dark:from-warm-950/50 dark:via-orange-950/20 dark:to-warm-950/40 dark:hover:border-orange-400/35"
                >
                  <span className="block text-sm font-semibold text-stone-900 dark:text-white">
                    Find Other Progress
                  </span>
                  <span className="mt-0.5 block text-[11px] text-stone-500 dark:text-stone-400">
                    See other profiles at {companyName.trim()} that already reached Round 1+
                  </span>
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </Modal>
  );
}

function RemoteDeliveryStatusPanel({
  delivery,
  ui,
  pollError,
  onDone,
  onClose,
}: {
  delivery: RemoteDelivery;
  ui: ReturnType<typeof remoteDeliveryUiState>;
  pollError: string;
  onDone: () => void;
  onClose: () => void;
}) {
  const done = isRemoteDeliveryTerminal(delivery);
  const bannerClass =
    ui.tone === "ok"
      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
      : ui.tone === "err"
        ? "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
        : "border-orange-500/25 bg-orange-500/10 text-orange-900 dark:text-orange-100";

  return (
    <div className="space-y-4">
      <div className={`rounded-xl border px-4 py-3 ${bannerClass}`} role="status" aria-live="polite">
        <div className="flex items-start gap-3">
          {ui.spinning ? (
            <span
              className="mt-0.5 h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
              aria-hidden="true"
            />
          ) : null}
          <div className="min-w-0">
            <p className="text-sm font-semibold">{ui.headline}</p>
            {ui.detail && ui.detail !== ui.headline ? (
              <p className="mt-1 text-sm opacity-90">{ui.detail}</p>
            ) : null}
            <p className="mt-2 text-xs opacity-70">
              Device: <span className="font-semibold">{delivery.deviceName}</span>
              {" · "}
              Status: <span className="font-mono">{delivery.status}</span>
            </p>
          </div>
        </div>
      </div>

      {pollError && !done ? (
        <p className="text-xs text-amber-700 dark:text-amber-300" role="alert">
          {pollError} Retrying…
        </p>
      ) : null}

      {!done ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Updating every few seconds. Leave this open until the remote PC finishes — do not expect a
          download in this browser.
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {done ? (
          <Button type="button" size="sm" onClick={onDone}>
            Done
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        )}
        {ui.tone === "err" ? (
          <Link
            href={REMOTE_SETTINGS_HREF}
            className="inline-flex items-center rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.05]"
            onClick={onClose}
          >
            Remote computer settings
          </Link>
        ) : null}
      </div>
    </div>
  );
}
