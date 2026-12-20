/** Resume-generation analysis — not written onto the DOCX. API key is exactly "business domain". */
export type ResumeBusinessDomain = {
  hiring_company: string;
  end_client: string;
  primary_business_domain: string;
  specific_subdomain: string;
  confidence: string;
  reasoning: string;
  sources: string[];
};

const BUSINESS_DOMAIN_KEYS = ["business domain", "businessDomain", "business_domain"] as const;

function pickString(row: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function pickSources(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => String(item ?? "").trim()).filter(Boolean);
}

/** Parse a business-domain object; return undefined when the payload is missing. */
export function parseResumeBusinessDomain(raw: unknown): ResumeBusinessDomain | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const row = raw as Record<string, unknown>;
  const parsed: ResumeBusinessDomain = {
    hiring_company: pickString(row, "hiring_company", "hiringCompany"),
    end_client: pickString(row, "end_client", "endClient"),
    primary_business_domain: pickString(
      row,
      "primary_business_domain",
      "primaryBusinessDomain"
    ),
    specific_subdomain: pickString(row, "specific_subdomain", "specificSubdomain"),
    confidence: pickString(row, "confidence"),
    reasoning: pickString(row, "reasoning"),
    sources: pickSources(row.sources),
  };

  const hasAnyField =
    parsed.hiring_company ||
    parsed.end_client ||
    parsed.primary_business_domain ||
    parsed.specific_subdomain ||
    parsed.confidence ||
    parsed.reasoning ||
    parsed.sources.length > 0;

  return hasAnyField ? parsed : undefined;
}

/** Read "business domain" (or aliases) from a JSON object such as content, result, or a render payload. */
export function pickResumeBusinessDomain(
  source: unknown
): ResumeBusinessDomain | undefined {
  if (!source || typeof source !== "object" || Array.isArray(source)) return undefined;
  const row = source as Record<string, unknown>;
  for (const key of BUSINESS_DOMAIN_KEYS) {
    const parsed = parseResumeBusinessDomain(row[key]);
    if (parsed) return parsed;
  }
  return undefined;
}

/** Shape sent to POST /resume/render under the exact "business domain" key. */
export function toResumeRenderBusinessDomain(
  domain: ResumeBusinessDomain
): Record<string, unknown> {
  return {
    hiring_company: domain.hiring_company,
    end_client: domain.end_client,
    primary_business_domain: domain.primary_business_domain,
    specific_subdomain: domain.specific_subdomain,
    confidence: domain.confidence,
    reasoning: domain.reasoning,
    sources: domain.sources,
  };
}
