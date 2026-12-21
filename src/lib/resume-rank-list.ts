/** Ranked technologies from generation JSON. API key is exactly "rank list". Display-only. */
export type ResumeRankList = Record<string, string>;

const RANK_LIST_KEYS = ["rank list", "rankList", "rank_list"] as const;

function rankIndex(key: string): number | null {
  const match = /^k(\d+)$/i.exec(key.trim());
  if (!match) return null;
  const index = Number(match[1]);
  return Number.isFinite(index) && index > 0 ? index : null;
}

function asTechName(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

function tryParseJson(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return undefined;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return undefined;
  }
}

function assignRank(target: ResumeRankList, key: string, value: string) {
  if (!value) return;
  const index = rankIndex(key);
  const normalized = index ? `k${index}` : key.trim();
  if (!normalized || target[normalized]) return;
  target[normalized] = value;
}

function nextRankKey(target: ResumeRankList): string {
  let index = 1;
  while (target[`k${index}`]) index += 1;
  return `k${index}`;
}

function sortRankList(list: ResumeRankList): ResumeRankList {
  const entries = Object.entries(list).sort(([left], [right]) => {
    const leftIndex = rankIndex(left);
    const rightIndex = rankIndex(right);
    if (leftIndex && rightIndex) return leftIndex - rightIndex;
    if (leftIndex) return -1;
    if (rightIndex) return 1;
    return left.localeCompare(right);
  });
  return Object.fromEntries(entries);
}

/** Normalize rank list payloads to { k1, k2, ... }. */
export function parseResumeRankList(raw: unknown): ResumeRankList | undefined {
  if (typeof raw === "string") {
    const parsed = tryParseJson(raw);
    if (parsed !== undefined) return parseResumeRankList(parsed);
    return undefined;
  }

  const collected: ResumeRankList = {};

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === "string" || typeof item === "number") {
        const value = asTechName(item);
        if (value) collected[nextRankKey(collected)] = value;
        continue;
      }
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const entries = Object.entries(item as Record<string, unknown>);
      if (entries.length === 1) {
        const [key, value] = entries[0];
        const tech = asTechName(value);
        if (!tech) continue;
        if (rankIndex(key)) assignRank(collected, key, tech);
        else collected[nextRankKey(collected)] = tech;
        continue;
      }
      const nested = parseResumeRankList(item);
      if (!nested) continue;
      for (const [key, value] of Object.entries(nested)) {
        if (rankIndex(key)) assignRank(collected, key, value);
        else collected[nextRankKey(collected)] = value;
      }
    }
  } else if (raw && typeof raw === "object") {
    const row = raw as Record<string, unknown>;
    const keyed = Object.entries(row).filter(([key]) => rankIndex(key));
    const source = keyed.length > 0 ? keyed : Object.entries(row);
    for (const [key, value] of source) {
      const tech = asTechName(value);
      if (!tech) continue;
      if (rankIndex(key)) assignRank(collected, key, tech);
      else collected[nextRankKey(collected)] = tech;
    }
  }

  const normalized = sortRankList(collected);
  return Object.keys(normalized).length > 0 ? normalized : undefined;
}

/** Read "rank list" (or aliases) from a JSON object such as content, result, or a render payload. */
export function pickResumeRankList(source: unknown): ResumeRankList | undefined {
  if (!source || typeof source !== "object" || Array.isArray(source)) return undefined;
  const row = source as Record<string, unknown>;
  for (const key of RANK_LIST_KEYS) {
    const parsed = parseResumeRankList(row[key]);
    if (parsed) return parsed;
  }
  return undefined;
}

export function formatResumeRankListLines(rankList: ResumeRankList): string {
  return Object.entries(sortRankList(rankList))
    .map(([key, value]) => `${key}: ${value}`)
    .join("\n");
}

export function resumeRankListEntries(rankList: ResumeRankList): Array<[string, string]> {
  return Object.entries(sortRankList(rankList));
}

/** Shape sent to POST /resume/render under the exact "rank list" key. */
export function toResumeRenderRankList(rankList: ResumeRankList): ResumeRankList {
  return sortRankList(rankList);
}
