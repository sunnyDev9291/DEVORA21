import { BACKEND_API_URL } from "@/lib/api-base-url";
import { isUserApiKey } from "@/lib/user-api-key";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type StreamBody = {
  messages?: Array<{ role?: string; content?: string }>;
  maxTokens?: number;
  jsonObject?: boolean;
  model?: string;
  userId?: string;
  customPrompt?: string;
  profilePrompt?: string;
  promptContent?: string;
  jobTitle?: string;
  jobDescription?: string;
  job_title?: string;
  job_description?: string;
  companyName?: string;
  company_name?: string;
  jobUrl?: string;
  job_url?: string;
  jobLink?: string;
  skipEnglishTeamGate?: boolean;
  skip_english_team_gate?: boolean;
};

async function readUpstreamError(response: Response): Promise<{
  status: number;
  body: Record<string, unknown>;
}> {
  const detail = await response.text().catch(() => "");
  if (!detail) {
    return {
      status: response.status,
      body: {
        error: `AI backend error (${response.status}): ${response.statusText}`,
      },
    };
  }
  try {
    const parsed = JSON.parse(detail) as Record<string, unknown>;
    return { status: response.status, body: parsed };
  } catch {
    return {
      status: response.status,
      body: { error: detail },
    };
  }
}

/**
 * Same-origin BFF for Claude stream.
 * Attaches AI_INTERNAL_API_KEY server-side and forwards userId / X-User-Id
 * so the backend can apply the saved profile prompt (no CORS header loss).
 */
export async function POST(req: Request) {
  let body: StreamBody;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (messages.length === 0) {
    return Response.json({ error: "messages are required." }, { status: 400 });
  }

  const userId = typeof body.userId === "string" ? body.userId.trim() : "";
  const authHeader = req.headers.get("authorization")?.trim() || "";
  const bearer = authHeader.replace(/^Bearer\s+/i, "").trim();
  const usingUserKey = isUserApiKey(bearer);
  const internalKey = process.env.AI_INTERNAL_API_KEY?.trim() || "";

  if (!usingUserKey && !internalKey) {
    return Response.json(
      {
        error:
          "AI backend is not configured. Set AI_INTERNAL_API_KEY on the server, or connect a dv21_ API key.",
      },
      { status: 500 }
    );
  }

  if (!usingUserKey && !userId) {
    return Response.json(
      {
        error:
          "Authentication required so the profile prompt can be applied. Sign in again, then retry Generate.",
      },
      { status: 401 }
    );
  }

  if (!BACKEND_API_URL) {
    return Response.json(
      { error: "AI backend is not configured. Set BACKEND_API_URL on the server." },
      { status: 500 }
    );
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "text/plain",
    Authorization: `Bearer ${usingUserKey ? bearer : internalKey}`,
  };
  if (userId) {
    headers["X-User-Id"] = userId;
  }
  const cookie = req.headers.get("cookie");
  if (cookie) {
    headers.Cookie = cookie;
  }

  const jobTitle =
    (typeof body.jobTitle === "string" && body.jobTitle.trim()) ||
    (typeof body.job_title === "string" && body.job_title.trim()) ||
    "";
  const jobDescription =
    (typeof body.jobDescription === "string" && body.jobDescription.trim()) ||
    (typeof body.job_description === "string" && body.job_description.trim()) ||
    "";
  const companyName =
    (typeof body.companyName === "string" && body.companyName.trim()) ||
    (typeof body.company_name === "string" && body.company_name.trim()) ||
    "";
  const jobUrl =
    (typeof body.jobUrl === "string" && body.jobUrl.trim()) ||
    (typeof body.job_url === "string" && body.job_url.trim()) ||
    (typeof body.jobLink === "string" && body.jobLink.trim()) ||
    "";

  const skipEnglishTeamGate = Boolean(
    body.skipEnglishTeamGate || body.skip_english_team_gate
  );
  const customPrompt =
    (typeof body.customPrompt === "string" && body.customPrompt.trim()) ||
    (typeof body.profilePrompt === "string" && body.profilePrompt.trim()) ||
    (typeof body.promptContent === "string" && body.promptContent.trim()) ||
    "";

  const model = typeof body.model === "string" ? body.model.trim() : "";

  // Job fields first + snake_case aliases for the English-team resume gate.
  const upstreamBody: Record<string, unknown> = {
    jobTitle,
    jobDescription,
    job_title: jobTitle,
    job_description: jobDescription,
    companyName,
    company_name: companyName,
    jobUrl,
    job_url: jobUrl,
    jobLink: jobUrl,
    messages,
    maxTokens: typeof body.maxTokens === "number" ? body.maxTokens : 4096,
    jsonObject: Boolean(body.jsonObject),
  };
  if (model) {
    upstreamBody.model = model;
  }
  if (userId) {
    upstreamBody.userId = userId;
  }
  if (customPrompt) {
    upstreamBody.customPrompt = customPrompt;
    upstreamBody.profilePrompt = customPrompt;
    upstreamBody.promptContent = customPrompt;
  }
  if (skipEnglishTeamGate) {
    upstreamBody.skipEnglishTeamGate = true;
    upstreamBody.skip_english_team_gate = true;
  }

  const query = new URLSearchParams();
  if (jobTitle) {
    query.set("jobTitle", jobTitle);
    query.set("job_title", jobTitle);
  }
  if (jobDescription) {
    const clipped =
      jobDescription.length > 2500 ? jobDescription.slice(0, 2500) : jobDescription;
    query.set("jobDescription", clipped);
    query.set("job_description", clipped);
  }
  if (companyName) {
    query.set("companyName", companyName);
    query.set("company_name", companyName);
  }
  if (jobUrl && jobUrl.length <= 1500) {
    query.set("jobUrl", jobUrl);
    query.set("job_url", jobUrl);
    query.set("jobLink", jobUrl);
  }
  const querySuffix = query.toString() ? `?${query.toString()}` : "";

  let upstream: Response;
  try {
    upstream = await fetch(
      `${BACKEND_API_URL}/ai/chat/completions/stream${querySuffix}`,
      {
        method: "POST",
        headers,
        body: JSON.stringify(upstreamBody),
      }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to reach AI backend.";
    return Response.json({ error: message }, { status: 502 });
  }

  if (!upstream.ok) {
    const { status, body: errorBody } = await readUpstreamError(upstream);
    const message =
      (typeof errorBody.error === "string" && errorBody.error) ||
      (typeof errorBody.message === "string" && errorBody.message) ||
      `AI backend error (${status}).`;
    return Response.json(
      {
        ...errorBody,
        error: message,
        message:
          typeof errorBody.message === "string" ? errorBody.message : message,
      },
      { status }
    );
  }

  if (!upstream.body) {
    return Response.json({ error: "No response stream from AI backend." }, { status: 502 });
  }

  return new Response(upstream.body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
