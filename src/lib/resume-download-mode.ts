import type { ResumeDeliverMode } from "@/lib/remote-devices-api";

/** Last chosen Here / Remote download location. */
export const RESUME_DOWNLOAD_MODE_STORAGE_KEY = "dv21:resume-download-mode";

export function readStoredResumeDownloadMode(): ResumeDeliverMode | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(RESUME_DOWNLOAD_MODE_STORAGE_KEY)?.trim().toLowerCase();
    if (raw === "here" || raw === "remote") return raw;
    return null;
  } catch {
    return null;
  }
}

export function storeResumeDownloadMode(mode: ResumeDeliverMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(RESUME_DOWNLOAD_MODE_STORAGE_KEY, mode);
  } catch {
    // ignore quota / private mode
  }
}
