import type { ResumeBusinessDomain } from "@/lib/resume-business-domain";
import type { ResumeRankList } from "@/lib/resume-rank-list";

export type { ResumeBusinessDomain };
export type { ResumeRankList };

export type ResumeProject = {
  name: string;
  businessChallenge: string;
  assignedResponsibility: string;
  action: string;
  result: string;
};

/** bullets = achievement lines; projects = BAR-style project blocks per company */
export type ResumeTemplateLayout = "bullets" | "projects";

export type ResumeExperience = {
  company: string;
  role: string;
  dates: string;
  /**
   * Optional workplace line under the job header (Joao-style templates),
   * e.g. "Boston, Massachusetts, USA | Remote".
   */
  location?: string;
  /** Used when layout is bullets (or as ATS fallback text). */
  bullets: string[];
  /** Used when layout is projects — one block per project under the company. */
  projects?: ResumeProject[];
};

export type ResumeEducation = {
  degree?: string;
  university?: string;
  period?: string;
};

/** Mode-1 skills JSON: category → items. */
export type ResumeSkillsMap = Record<string, string[]>;

export type GeneratedResumeContent = {
  title: string;
  summary: string;
  /**
   * Canonical AI/render shape: { "Frontend": ["React", ...], "Backend": [...] }.
   * Legacy string "Category: a, b" is normalized into this map on parse.
   */
  skills: ResumeSkillsMap;
  /** AI-resolved resume file base name (no .docx) — frozen after generation. */
  fileName?: string;
  layout?: ResumeTemplateLayout;
  experiences: ResumeExperience[];
  /** Optional education block for style-slot backends (degree / university / period). */
  education?: ResumeEducation;
  /**
   * Hiring / client / domain analysis from generation JSON.
   * Display-only — not filled onto the resume document.
   */
  businessDomain?: ResumeBusinessDomain;
  /**
   * Ranked technologies from generation JSON (`rank list`).
   * Display-only — not filled onto the resume document.
   */
  rankList?: ResumeRankList;
};

export type ResumeGenerateResponse = {
  content: GeneratedResumeContent;
  templateName: string;
};

export type ResumeBuildResponse = {
  templateName: string;
  docxBase64: string;
  fileName: string;
};

export type ResumeArchiveResponse = {
  resumeName: string;
  pdfFileName: string;
  pdfBase64: string;
};

export type AtsScoreBreakdown = {
  category: string;
  score: number;
  maxScore: number;
  notes: string;
};

export type AtsPassGate = {
  name: string;
  passed: boolean;
  detail: string;
};

export type AtsScoreResult = {
  overall: number;
  passed: boolean;
  breakdown: AtsScoreBreakdown[];
  matchedKeywords: string[];
  missingKeywords: string[];
  recommendations: string[];
  summary: string;
  /** Strict algorithm pass gates — all must pass for `passed: true`. */
  gates?: AtsPassGate[];
  mustHaveCoverage?: number;
  algorithm?: string;
};

export type RuleKeepCheck = {
  id: string;
  rule: string;
  category: string;
  passed: boolean;
  detail: string;
};

export type RuleKeepScoreResult = {
  overall: number;
  passed: boolean;
  totalRules: number;
  passedRules: number;
  rules: RuleKeepCheck[];
  recommendations: string[];
  summary: string;
  algorithm?: string;
};

/** Combined ATS + Rule Keep score shown as one resume quality metric. */
export type ResumeUnifiedScoreResult = {
  overall: number;
  passed: boolean;
  summary: string;
  ats: AtsScoreResult;
  ruleKeep: RuleKeepScoreResult;
  hasRules: boolean;
};
