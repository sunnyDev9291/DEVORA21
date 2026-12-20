/** Resume-generation analysis — not written onto the DOCX. API key is exactly "business domain". */
export type ResumeBusinessDomain = {
  hiring_company: string;
  end_client: string;
  primary_business_domain: string;
  specific_subdomain: string;
  confidence: string;
  reasoning: string;
  sources: string[];
  /** Any other keys returned on the business-domain object. */
  extras?: Array<{ label: string; value: string }>;
};

const BUSINESS_DOMAIN_KEYS = ["business domain", "businessDomain", "business_domain"] as const;

function stringifyField(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    return value.map((item) => stringifyField(item)).filter(Boolean).join(", ");
  }
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([key, nested]) => {
        const text = stringifyField(nested);
        return text ? `${key}: ${text}` : "";
      })
      .filter(Boolean)
      .join("; ");
  }
  return "";
}

function pickString(row: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const text = stringifyField(row[key]);
    if (text) return text;
  }
  return "";
}

function pickSources(raw: unknown): string[] {
  if (typeof raw === "string") {
    return raw
      .split(/\n|;/)
      .map((item) => item.replace(/^\s*[-*]\s*/, "").trim())
      .filter(Boolean);
  }
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => stringifyField(item)).filter(Boolean);
}

const LABELED_FIELD_ALIASES: Array<{
  key: keyof Omit<ResumeBusinessDomain, "sources" | "extras"> | "sources";
  labels: string[];
}> = [
  { key: "hiring_company", labels: ["hiring_company", "hiring company", "hiringcompany"] },
  { key: "end_client", labels: ["end_client", "end client", "endclient"] },
  {
    key: "primary_business_domain",
    labels: ["primary_business_domain", "primary business domain", "primarybusinessdomain"],
  },
  {
    key: "specific_subdomain",
    labels: ["specific_subdomain", "specific subdomain", "specificsubdomain"],
  },
  { key: "confidence", labels: ["confidence"] },
  { key: "reasoning", labels: ["reasoning"] },
  { key: "sources", labels: ["sources"] },
];

function normalizeLabel(label: string): string {
  return label.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
}

/** Recover fields when the model or a normalizer flattened the object into labeled lines. */
function parseLabeledBusinessDomainText(text: string): ResumeBusinessDomain | undefined {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length < 2) return undefined;

  const parsed = emptyBusinessDomain();
  let matched = 0;
  let current: keyof Omit<ResumeBusinessDomain, "extras"> | null = null;

  for (const line of lines) {
    const bullet = line.match(/^[-*]\s+(.+)$/);
    if (bullet && current === "sources") {
      parsed.sources.push(bullet[1].trim());
      continue;
    }

    const match = line.match(/^([^:]+):\s*(.*)$/);
    if (!match) {
      if (current && current !== "sources" && parsed[current]) {
        parsed[current] = `${parsed[current]}\n${line}`;
      }
      continue;
    }

    const label = normalizeLabel(match[1]);
    const field = LABELED_FIELD_ALIASES.find((item) =>
      item.labels.some((alias) => normalizeLabel(alias) === label)
    );
    if (!field) {
      current = null;
      continue;
    }

    matched += 1;
    current = field.key;
    const value = match[2].trim();
    if (field.key === "sources") {
      parsed.sources.push(...pickSources(value));
    } else {
      parsed[field.key] = value;
    }
  }

  return matched >= 2 ? parsed : undefined;
}

function emptyBusinessDomain(): ResumeBusinessDomain {
  return {
    hiring_company: "",
    end_client: "",
    primary_business_domain: "",
    specific_subdomain: "",
    confidence: "",
    reasoning: "",
    sources: [],
  };
}

function tryParseJsonObject(text: string): Record<string, unknown> | undefined {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{")) return undefined;
  try {
    const value = JSON.parse(trimmed) as unknown;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
  } catch {
    // plain string, not JSON
  }
  return undefined;
}

/** Parse a business-domain object; return undefined when the payload is missing. */
export function parseResumeBusinessDomain(raw: unknown): ResumeBusinessDomain | undefined {
  if (typeof raw === "string") {
    const asObject = tryParseJsonObject(raw);
    if (asObject) return parseResumeBusinessDomain(asObject);
    const text = raw.trim();
    if (!text) return undefined;
    const labeled = parseLabeledBusinessDomainText(text);
    if (labeled) return labeled;
    return { ...emptyBusinessDomain(), primary_business_domain: text };
  }

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const row = raw as Record<string, unknown>;
  const parsed: ResumeBusinessDomain = {
    hiring_company: pickString(row, "hiring_company", "hiringCompany", "Hiring company"),
    end_client: pickString(row, "end_client", "endClient", "End client"),
    primary_business_domain: pickString(
      row,
      "primary_business_domain",
      "primaryBusinessDomain",
      "Primary business domain"
    ),
    specific_subdomain: pickString(
      row,
      "specific_subdomain",
      "specificSubdomain",
      "Specific subdomain"
    ),
    confidence: pickString(row, "confidence", "Confidence"),
    reasoning: pickString(row, "reasoning", "Reasoning"),
    sources: pickSources(row.sources ?? row.Sources),
  };

  const knownKeys = new Set([
    "hiring_company",
    "hiringCompany",
    "Hiring company",
    "end_client",
    "endClient",
    "End client",
    "primary_business_domain",
    "primaryBusinessDomain",
    "Primary business domain",
    "specific_subdomain",
    "specificSubdomain",
    "Specific subdomain",
    "confidence",
    "Confidence",
    "reasoning",
    "Reasoning",
    "sources",
    "Sources",
  ]);
  const extras = Object.entries(row)
    .filter(([key]) => !knownKeys.has(key))
    .map(([key, value]) => ({ label: key, value: stringifyField(value) }))
    .filter((item) => item.value);
  if (extras.length > 0) parsed.extras = extras;

  const hasAnyField =
    parsed.hiring_company ||
    parsed.end_client ||
    parsed.primary_business_domain ||
    parsed.specific_subdomain ||
    parsed.confidence ||
    parsed.reasoning ||
    parsed.sources.length > 0 ||
    extras.length > 0;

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

export const BUSINESS_DOMAIN_FIELD_LABELS: Array<{
  key: keyof Omit<ResumeBusinessDomain, "sources" | "extras">;
  label: string;
}> = [
  { key: "hiring_company", label: "Hiring company" },
  { key: "end_client", label: "End client" },
  { key: "primary_business_domain", label: "Primary business domain" },
  { key: "specific_subdomain", label: "Specific subdomain" },
  { key: "confidence", label: "Confidence" },
  { key: "reasoning", label: "Reasoning" },
];

/** Labeled lines for the complete-stream view. Always lists every field. */
export function formatResumeBusinessDomainLines(domain: ResumeBusinessDomain): string {
  const lines = BUSINESS_DOMAIN_FIELD_LABELS.map(
    ({ key, label }) => `${label}: ${domain[key] || "—"}`
  );
  if (domain.sources.length > 0) {
    lines.push("Sources:");
    for (const source of domain.sources) lines.push(`- ${source}`);
  } else {
    lines.push("Sources: —");
  }
  for (const extra of domain.extras ?? []) {
    lines.push(`${extra.label}: ${extra.value}`);
  }
  return lines.join("\n");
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
