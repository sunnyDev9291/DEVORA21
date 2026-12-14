import type { GeneratedResumeContent } from "@/lib/resume-types";
import {
  extractResumeTitleHeadline,
  sanitizeResumeFileBaseName,
} from "@/lib/resume-filename";

/** Leading seniority / level tokens — kept when syncing a title change into roles/summary. */
const SENIORITY_TOKEN =
  /^(junior|jr|associate|mid-level|midlevel|mid|senior|sr|staff|principal|lead|head|distinguished|fellow)$/i;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function slugifyRole(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/** Split "Senior Staff Software Engineer" → prefix "Senior Staff", core "Software Engineer". */
export function splitSeniorityFromHeadline(headline: string): { prefix: string; core: string } {
  const parts = headline.trim().split(/\s+/).filter(Boolean);
  const levels: string[] = [];
  let i = 0;
  while (i < parts.length && SENIORITY_TOKEN.test(parts[i])) {
    levels.push(parts[i]);
    i += 1;
  }
  return {
    prefix: levels.join(" "),
    core: parts.slice(i).join(" ").trim(),
  };
}

/** Match a phrase even when spaces and hyphens differ ("Full Stack" / "Full-Stack"). */
function phrasePattern(phrase: string): string {
  return escapeRegex(phrase.trim()).replace(/\\ /g, "[\\s-]+");
}

function replacePhrase(text: string, oldPhrase: string, newPhrase: string): string {
  if (!text || !oldPhrase.trim() || !newPhrase.trim()) return text;
  if (oldPhrase.trim().toLowerCase() === newPhrase.trim().toLowerCase()) return text;
  return text.replace(new RegExp(phrasePattern(oldPhrase), "gi"), newPhrase.trim());
}

function containsPhrase(text: string, phrase: string): boolean {
  if (!text || !phrase.trim()) return false;
  return new RegExp(phrasePattern(phrase), "i").test(text);
}

/**
 * Put the new resume headline into summary text.
 * Replaces the previous headline (including seniority). Falls back to the job-title
 * core, then to a seniority-only swap when the core did not change.
 */
function reflectHeadlineInSummary(summary: string, oldHeadline: string, newHeadline: string): string {
  if (!summary.trim() || !oldHeadline || !newHeadline) return summary;
  if (oldHeadline.toLowerCase() === newHeadline.toLowerCase()) return summary;

  if (containsPhrase(summary, oldHeadline)) {
    return replacePhrase(summary, oldHeadline, newHeadline);
  }

  const { prefix: oldPrefix, core: oldCore } = splitSeniorityFromHeadline(oldHeadline);
  const { prefix: newPrefix, core: newCore } = splitSeniorityFromHeadline(newHeadline);

  let next = summary;
  if (oldCore && newCore && oldCore.toLowerCase() !== newCore.toLowerCase() && containsPhrase(next, oldCore)) {
    next = replacePhrase(next, oldCore, newCore);
  }

  if (oldPrefix && newPrefix && oldPrefix.toLowerCase() !== newPrefix.toLowerCase()) {
    const core = newCore || oldCore;
    if (core && containsPhrase(next, `${oldPrefix} ${core}`)) {
      next = replacePhrase(next, `${oldPrefix} ${core}`, `${newPrefix} ${core}`);
    }
  }

  return next;
}

/** First company role/title follows the new resume headline. Skill text after `|` stays. */
function reflectHeadlineInFirstCompanyTitle(role: string, newHeadline: string): string {
  const trimmed = role.trim();
  if (!newHeadline) return role;

  const boldWrapped = /^\*\*([\s\S]+)\*\*$/.test(trimmed);
  const inner = (boldWrapped ? trimmed.slice(2, -2) : trimmed).trim();
  const pipeAt = inner.indexOf("|");
  const nextInner =
    pipeAt === -1
      ? newHeadline
      : `${newHeadline} ${inner.slice(pipeAt).trimStart()}`.replace(/\s+\|/, " |");

  if (!nextInner) return role;
  return boldWrapped ? `**${nextInner}**` : nextInner;
}

/** Replace the role slug / underscored headline inside a resume file base name. */
export function replaceRoleInResumeFileBaseName(
  baseName: string,
  oldHeadline: string,
  newHeadline: string
): string {
  if (!baseName.trim() || !oldHeadline.trim() || !newHeadline.trim()) return baseName;

  const { core: oldCoreRaw } = splitSeniorityFromHeadline(oldHeadline);
  const { core: newCoreRaw } = splitSeniorityFromHeadline(newHeadline);
  const oldPlain = (oldCoreRaw || oldHeadline).trim();
  const newPlain = (newCoreRaw || newHeadline).trim();

  let result = baseName;

  // Spaced core title (e.g. "Software Engineer" — not "Senior Software Engineer")
  if (oldPlain && newPlain && oldPlain.toLowerCase() !== newPlain.toLowerCase()) {
    result = result.replace(new RegExp(escapeRegex(oldPlain), "gi"), newPlain);
  }

  const oldUnderscore = oldPlain.replace(/\s+/g, "_");
  const newUnderscore = newPlain.replace(/\s+/g, "_");
  if (oldUnderscore && newUnderscore && oldUnderscore.toLowerCase() !== newUnderscore.toLowerCase()) {
    result = result.replace(new RegExp(escapeRegex(oldUnderscore), "gi"), newUnderscore);
  }

  const oldSlug = slugifyRole(oldPlain);
  const newSlug = slugifyRole(newPlain);
  if (oldSlug && newSlug && oldSlug !== newSlug) {
    result = result.replace(new RegExp(escapeRegex(oldSlug), "gi"), newSlug);
  }

  return sanitizeResumeFileBaseName(result);
}

/**
 * When the resume title's main role (text before the first `|`) changes, write that
 * headline into the summary and the first company's role/title. Later companies stay
 * as they are. Seniority changes (Senior → Staff) are included.
 */
export function applyResumeTitleHeadlineChange(
  content: GeneratedResumeContent,
  nextTitle: string,
  previousHeadline: string
): GeneratedResumeContent {
  const newHeadline = extractResumeTitleHeadline(nextTitle);
  const oldHeadline = previousHeadline.trim();

  if (!newHeadline) {
    return { ...content, title: nextTitle };
  }

  if (!oldHeadline || oldHeadline.toLowerCase() === newHeadline.toLowerCase()) {
    return { ...content, title: nextTitle };
  }

  const summary = reflectHeadlineInSummary(content.summary, oldHeadline, newHeadline);
  const experiences = content.experiences.map((exp, index) =>
    index === 0 ? { ...exp, role: reflectHeadlineInFirstCompanyTitle(exp.role, newHeadline) } : exp
  );

  const nextFileName = content.fileName?.trim()
    ? replaceRoleInResumeFileBaseName(content.fileName, oldHeadline, newHeadline)
    : content.fileName;

  return {
    ...content,
    title: nextTitle,
    summary,
    experiences,
    ...(nextFileName?.trim() ? { fileName: nextFileName } : {}),
  };
}
