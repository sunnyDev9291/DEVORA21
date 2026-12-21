/** Persist the Apply / one-click choice for filling hidden DOCX job fields. */
export const FILL_HIDDEN_JOB_FIELDS_STORAGE_KEY = "dv21:resume-fill-hidden-job-fields";
export const FILL_HIDDEN_JOB_FIELDS_EVENT = "dv21:resume-fill-hidden-job-fields";

/** Default ON: write posting title and description into hidden template fields. */
export const DEFAULT_FILL_HIDDEN_JOB_FIELDS = true;

export function readStoredFillHiddenJobFields(): boolean {
  if (typeof window === "undefined") return DEFAULT_FILL_HIDDEN_JOB_FIELDS;
  try {
    const raw = window.localStorage.getItem(FILL_HIDDEN_JOB_FIELDS_STORAGE_KEY)?.trim().toLowerCase();
    if (raw === "false" || raw === "0" || raw === "off") return false;
    if (raw === "true" || raw === "1" || raw === "on") return true;
    return DEFAULT_FILL_HIDDEN_JOB_FIELDS;
  } catch {
    return DEFAULT_FILL_HIDDEN_JOB_FIELDS;
  }
}

export function storeFillHiddenJobFields(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FILL_HIDDEN_JOB_FIELDS_STORAGE_KEY, enabled ? "true" : "false");
    window.dispatchEvent(
      new CustomEvent(FILL_HIDDEN_JOB_FIELDS_EVENT, { detail: enabled })
    );
  } catch {
    // ignore quota / private mode
  }
}
