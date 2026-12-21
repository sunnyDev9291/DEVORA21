/** Canonical resume JSON shape the profile writing prompt must request. */
export const RESUME_WRITING_PROMPT_JSON_SHAPE = `{
  "business domain": {
    "hiring_company": "<non-empty string>",
    "end_client": "<non-empty string>",
    "primary_business_domain": "<non-empty string>",
    "specific_subdomain": "<non-empty string>",
    "confidence": "High | Medium | Low",
    "reasoning": "<non-empty string>",
    "sources": []
  },
  "title": "<non-empty string>",
  "summary": "<non-empty string>",
  "experiences": [],
  "skills": { "<CategoryName>": ["item"] },
  "rank list": {
    "k1": "<non-empty string>",
    "k2": "<non-empty string>"
  },
  "fileName": "<non-empty string>"
}`;

const SHAPE_MARKER = "Resume JSON output shape:";

/**
 * Keep the profile writing prompt aligned with the current resume JSON shape.
 * Does not rewrite the rest of the user's writing rules.
 */
export function alignWritingPromptJsonTemplate(prompt: string): string {
  const trimmed = prompt.trim();
  if (!trimmed) return "";
  if (trimmed.includes('"business domain"') && trimmed.includes('"rank list"')) {
    return trimmed;
  }

  const withoutOldBlock = trimmed.includes(SHAPE_MARKER)
    ? trimmed.slice(0, trimmed.indexOf(SHAPE_MARKER)).trimEnd()
    : trimmed;

  return [
    withoutOldBlock,
    "",
    SHAPE_MARKER,
    "Return ONLY valid JSON matching this shape. \"business domain\" and \"rank list\" are objects, not strings.",
    RESUME_WRITING_PROMPT_JSON_SHAPE,
  ].join("\n");
}
