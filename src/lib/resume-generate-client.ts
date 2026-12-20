import type { GeneratedResumeContent } from "@/lib/resume-types";
import {
  detectResumeGenerationPhase,
  pickResumeModelText,
  RESUME_MAX_TOKENS,
  type ResumeGenerationPhase,
} from "@/lib/resume-prompt";
import { iterateBrowserAiStream } from "@/lib/browser-ai-stream";
import type { ResumeMergeContext } from "@/lib/resume-generate-prep";
import { getUserApiKey, isUserApiKey } from "@/lib/user-api-key";
import {
  EnglishTeamRequiredError,
  parseEnglishTeamRequired,
} from "@/lib/english-team-gate";

export interface ResumeGenerateResult {
  content: GeneratedResumeContent;
  templateName: string;
}

interface PrepareResponse {
  mode?: string;
  templateName?: string;
  templateId?: string;
  messages?: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  mergeContext?: ResumeMergeContext;
  /** Server AI_INTERNAL_API_KEY for browser → api.devora21.com stream auth. */
  streamAuthToken?: string;
  task?: string;
  error?: string;
  message?: string;
  code?: string;
  answer?: string;
  workWithEnglishTeam?: boolean;
}

function previewRawText(text: string, max = 800): string {
  const trimmed = text.trim();
  if (!trimmed) return "(empty)";
  return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max)}…`;
}

/**
 * Resume Web UI generate:
 * 1) Lightweight Next prepare (auth token + mergeContext only — no FE-built Claude prompt)
 * 2) Browser streams api.devora21.com with jsonObject + templateId + JD
 *    Backend builds the prompt from stored DOCX structure (messages may be [])
 * 3) Finalize parses streamed JSON for the review UI
 */
export async function generateResume(
  body: Record<string, unknown>,
  handlers: {
    onPhase?: (phase: ResumeGenerationPhase) => void;
    onOutput?: (text: string, full: string) => void;
    signal?: AbortSignal;
    /** Always true for create/improve — English-team gate is disabled in the UI. */
    skipEnglishTeamGate?: boolean;
    /** Claude model id for this generation (e.g. claude-sonnet-4-6). */
    model?: string;
  }
): Promise<ResumeGenerateResult> {
  handlers.onPhase?.("starting");

  const userId = typeof body.userId === "string" ? body.userId.trim() : "";
  // ORIGINAL posting title only. Never previousContent.title / generated Staff + skills headline.
  const jobTitle = typeof body.jobTitle === "string" ? body.jobTitle.trim() : "";
  const jobDescription =
    typeof body.jobDescription === "string" ? body.jobDescription.trim() : "";
  const companyName =
    (typeof body.companyName === "string" && body.companyName.trim()) ||
    (typeof body.company_name === "string" && body.company_name.trim()) ||
    "";
  const jobUrl =
    (typeof body.jobUrl === "string" && body.jobUrl.trim()) ||
    (typeof body.job_url === "string" && body.job_url.trim()) ||
    (typeof body.jobLink === "string" && body.jobLink.trim()) ||
    "";
  const customPrompt =
    typeof body.customPrompt === "string" ? body.customPrompt.trim() : "";
  const templateId =
    typeof body.templateId === "string" ? body.templateId.trim() : "";
  const task = typeof body.task === "string" ? body.task.trim() : "";
  const model =
    (typeof handlers.model === "string" && handlers.model.trim()) ||
    (typeof body.model === "string" && body.model.trim()) ||
    "";
  const userApiKey = getUserApiKey();
  const usingUserApiKey = Boolean(userApiKey && isUserApiKey(userApiKey));

  if (!usingUserApiKey && !userId) {
    throw new Error(
      "Authentication required so the profile prompt can be applied. Sign in again, then retry Generate."
    );
  }

  if (!jobTitle && !jobDescription) {
    throw new Error("Job title or job description is required for resume generation.");
  }

  if (!companyName) {
    throw new Error("Company name is required for resume generation.");
  }

  const prepRes = await fetch("/api/resume/generate/start", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: handlers.signal,
  });

  const prep = (await prepRes.json()) as PrepareResponse;
  if (!prepRes.ok) {
    const gated = parseEnglishTeamRequired(prep, prepRes.status);
    if (gated) throw gated;
    throw new Error(prep.error || prep.message || `Prepare failed (${prepRes.status}).`);
  }
  if (!prep.templateName || !prep.mergeContext) {
    throw new Error(
      `Unexpected prepare response from resume generator: ${JSON.stringify(prep).slice(0, 400)}`
    );
  }

  const streamAuthToken = userApiKey || prep.streamAuthToken?.trim() || "";
  if (!streamAuthToken) {
    throw new Error(
      "Missing AI stream auth. Connect a dv21_ API key, or set AI_INTERNAL_API_KEY on the server for cookie sessions."
    );
  }

  handlers.onPhase?.("analyzing");

  // Backend-owned resume prompt: empty messages + templateId + JD / writing prompt.
  const messages = Array.isArray(prep.messages) ? prep.messages : [];
  const resolvedTemplateId = templateId || prep.templateId || prep.mergeContext.templateId;

  let output = "";
  try {
    for await (const delta of iterateBrowserAiStream(messages, RESUME_MAX_TOKENS, {
      // Literal boolean — string "true" breaks backend resume mode ("messages is required").
      jsonObject: true as boolean,
      signal: handlers.signal,
      authToken: streamAuthToken,
      userId: userId || undefined,
      customPrompt: customPrompt || undefined,
      jobTitle,
      jobDescription,
      companyName,
      jobUrl,
      templateId: resolvedTemplateId || undefined,
      task: task || prep.task || undefined,
      model: model || undefined,
      skipEnglishTeamGate: handlers.skipEnglishTeamGate !== false,
    })) {
      if (!delta.content) continue;
      output += delta.content;
      handlers.onOutput?.(delta.content, output);
      handlers.onPhase?.(detectResumeGenerationPhase("", output));
    }
  } catch (err) {
    if (err instanceof EnglishTeamRequiredError) throw err;
    throw err;
  }

  handlers.onPhase?.("finalizing");

  const modelText = pickResumeModelText(output, "");
  if (!modelText.trim()) {
    throw new Error(
      `AI returned no content after stream. Raw response:\n${previewRawText(output)}`
    );
  }

  const finalizeRes = await fetch("/api/resume/generate/finalize", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      modelText,
      templateName: prep.templateName,
      mergeContext: prep.mergeContext,
    }),
    signal: handlers.signal,
  });

  const finalized = (await finalizeRes.json().catch(() => null)) as {
    content?: GeneratedResumeContent;
    templateName?: string;
    error?: string;
  } | null;

  if (!finalizeRes.ok) {
    const detail = finalized?.error || `Finalize failed (${finalizeRes.status}).`;
    throw new Error(`${detail}\n\nRaw AI text:\n${previewRawText(modelText)}`);
  }
  if (!finalized?.content || !finalized.templateName) {
    throw new Error(
      `Could not parse streamed AI JSON into resume content.\n\nRaw AI text:\n${previewRawText(modelText)}`
    );
  }

  return { content: finalized.content, templateName: finalized.templateName };
}
