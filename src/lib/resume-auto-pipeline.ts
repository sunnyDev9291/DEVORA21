import { getApiErrorMessage } from "@/lib/auth-api";
import { integrationsApi } from "@/lib/integrations-api";
import {
  getDefaultJobCommunityProfileId,
  hasJobCommunityIntegrationKey,
} from "@/lib/job-community-storage";
import { readStoredResumeDownloadMode } from "@/lib/resume-download-mode";
import {
  deliverResumeArchive,
  downloadDeliverFiles,
  getRemoteDelivery,
  isRemoteDeliveryTerminal,
  remoteDeliveryUiState,
  remoteDevicesApi,
  type RemoteDevice,
  type ResumeDeliverMode,
} from "@/lib/remote-devices-api";

export type ResumeAutoPipelineStepKey = "generate" | "render" | "download" | "log";

export type ResumeAutoPipelineStepState = "pending" | "active" | "done" | "error" | "skipped";

export type ResumeAutoPipelineStep = {
  key: ResumeAutoPipelineStepKey;
  label: string;
  state: ResumeAutoPipelineStepState;
};

export const RESUME_AUTO_PIPELINE_STEPS: ResumeAutoPipelineStep[] = [
  { key: "generate", label: "Generate AI content", state: "pending" },
  { key: "render", label: "Render resume", state: "pending" },
  { key: "download", label: "Download to default device", state: "pending" },
  { key: "log", label: "Add bid log", state: "pending" },
];

const REMOTE_POLL_MS = 2500;
const REMOTE_POLL_TIMEOUT_MS = 5 * 60 * 1000;

function pickDefaultDevice(devices: RemoteDevice[]): RemoteDevice | undefined {
  const active = devices.filter((device) => !device.revokedAt);
  return active.find((device) => device.isDefault) ?? active[0];
}

async function waitForRemoteDelivery(
  deliveryId: string,
  onStatus?: (message: string) => void
): Promise<void> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < REMOTE_POLL_TIMEOUT_MS) {
    const delivery = await getRemoteDelivery(deliveryId);
    const ui = remoteDeliveryUiState(delivery);
    onStatus?.(ui.detail || ui.headline);
    if (isRemoteDeliveryTerminal(delivery)) {
      if (delivery.isSuccess || delivery.status === "delivered") return;
      throw new Error(delivery.error || delivery.message || "Remote download failed.");
    }
    await new Promise((resolve) => window.setTimeout(resolve, REMOTE_POLL_MS));
  }
  throw new Error("Timed out waiting for the default remote computer to download the resume.");
}

/** Download using the saved Here/Remote choice, or the default remote computer when unset. */
export async function downloadResumeToDefaultDevice(
  archiveId: string,
  onStatus?: (message: string) => void
): Promise<string> {
  const devices = await remoteDevicesApi.list().catch(() => [] as RemoteDevice[]);
  const defaultDevice = pickDefaultDevice(devices);
  const storedMode = readStoredResumeDownloadMode();
  const mode: ResumeDeliverMode =
    storedMode ?? (defaultDevice ? "remote" : "here");

  if (mode === "remote") {
    if (!defaultDevice) {
      throw new Error("Add a default remote computer before downloading to a remote device.");
    }
    onStatus?.(`Sending resume to ${defaultDevice.name}…`);
    const result = await deliverResumeArchive(archiveId, {
      mode: "remote",
      deviceId: defaultDevice.id,
      includePdf: true,
      includeDocx: false,
    });
    if (result.mode !== "remote" || !result.deliveryId) {
      throw new Error("Backend did not return a remote delivery id.");
    }
    if (result.isSuccess || result.status === "delivered") {
      return `Downloaded on ${result.deviceName || defaultDevice.name}.`;
    }
    await waitForRemoteDelivery(result.deliveryId, onStatus);
    return `Downloaded on ${result.deviceName || defaultDevice.name}.`;
  }

  onStatus?.("Downloading on this device…");
  const result = await deliverResumeArchive(archiveId, {
    mode: "here",
    includePdf: true,
    includeDocx: false,
  });
  if (result.mode !== "here") {
    throw new Error("Backend did not return a local download.");
  }
  await downloadDeliverFiles(result);
  return "Download started on this device.";
}

export type ResumeAutoBidLogResult = {
  skipped?: boolean;
  message: string;
};

/** Create the bid log with the default Job Community profile when a key is saved. */
export async function addResumeBidLog(options: {
  archiveId: string;
  jobUrl?: string;
  userId?: string;
}): Promise<ResumeAutoBidLogResult> {
  if (!hasJobCommunityIntegrationKey()) {
    return {
      skipped: true,
      message: "Bid log skipped — add a Job Community key under My account to create logs automatically.",
    };
  }

  const profileId = getDefaultJobCommunityProfileId(options.userId)?.trim();
  if (!profileId) {
    return {
      skipped: true,
      message: "Bid log skipped — pick a default Job Community profile under My account.",
    };
  }

  try {
    const result = await integrationsApi.createBidLog({
      profile_id: profileId,
      archive_id: options.archiveId,
      job_url: options.jobUrl?.trim() || undefined,
    });
    const warningText = integrationsApi.formatWarnings(result.warnings);
    return {
      message: warningText
        ? `${result.message || "Bid log created."} ${warningText}`.trim()
        : result.message || "Bid log created successfully.",
    };
  } catch (err) {
    throw new Error(getApiErrorMessage(err, "Could not create bid log."));
  }
}

export function resumeAutoPipelinePercent(steps: ResumeAutoPipelineStep[]): number {
  const weights: Record<ResumeAutoPipelineStepKey, number> = {
    generate: 45,
    render: 25,
    download: 20,
    log: 10,
  };
  let done = 0;
  for (const step of steps) {
    if (step.state === "done" || step.state === "skipped") done += weights[step.key];
    else if (step.state === "active") done += Math.round(weights[step.key] * 0.45);
  }
  return Math.max(0, Math.min(100, done));
}
