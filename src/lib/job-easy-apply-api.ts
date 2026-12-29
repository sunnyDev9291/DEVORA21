import { apiAuthFetch } from "@/lib/api-auth";
import { API_BASE_URL } from "@/lib/api-base-url";
import { isHttpJobUrl } from "@/lib/resume-job-url";

export type JobEasyApplyStatus = "easy" | "not-easy" | "unknown";

/** True for http(s) URLs hosted on linkedin.com or one of its subdomains. */
export function isLinkedInHostUrl(value: string): boolean {
  if (!isHttpJobUrl(value)) return false;
  try {
    const host = new URL(value.trim()).hostname.toLowerCase().replace(/\.$/, "");
    return host === "linkedin.com" || host.endsWith(".linkedin.com");
  } catch {
    return false;
  }
}

/** POST /jobs/easy-apply. Returns null when the backend says the URL is not LinkedIn. */
export async function checkJobEasyApply(
  url: string,
  signal?: AbortSignal
): Promise<JobEasyApplyStatus | null> {
  const res = await apiAuthFetch(`${API_BASE_URL}/jobs/easy-apply`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ url: url.trim() }),
    signal,
  });
  if (!res.ok) throw new Error(`Easy Apply check failed (${res.status}).`);

  const data = (await res.json()) as Record<string, unknown> | null;
  if (!data || typeof data !== "object") return "unknown";
  if (data.linkedin === false) return null;
  if (data.checked === true) {
    if (data.isEasyApply === true) return "easy";
    if (data.isEasyApply === false) return "not-easy";
  }
  return "unknown";
}
