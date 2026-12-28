"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { GeneratedResumeContent, ResumeExperience, ResumeProject } from "@/lib/resume-types";
import { isProjectLayout } from "@/lib/resume-experience-utils";
import { extractResumeTitleHeadline, sanitizeResumeFileBaseName } from "@/lib/resume-filename";
import {
  applyResumeTitleHeadlineChange,
  replaceRoleInResumeFileBaseName,
} from "@/lib/resume-title-sync";
import {
  countResumeSkillCategories,
  countResumeSkillItems,
  isResumeSkillsEmpty,
  normalizeResumeSkills,
  type ResumeSkillsMap,
} from "@/lib/resume-skills";
import {
  countTemplateSkillCategories,
  templateJobBulletSlotCount,
  type ResumeTemplateStructureJob,
} from "@/lib/resume-template-structure";
import MarkdownBoldTextarea from "@/components/ui/MarkdownBoldTextarea";
import ResumeBusinessDomainSection from "@/components/ui/ResumeBusinessDomainSection";
import ResumeRankListSection from "@/components/ui/ResumeRankListSection";
import ResumeFillHiddenJobFieldsToggle from "@/components/ui/ResumeFillHiddenJobFieldsToggle";
import ResumeRegenerateDiffPanel from "@/components/ui/ResumeRegenerateDiffPanel";
import type { FeedbackResolution, ResumeFieldChange } from "@/lib/resume-content-diff";

interface ResumeContentReviewProps {
  content: GeneratedResumeContent;
  onChange: (content: GeneratedResumeContent) => void;
  onApply: () => void;
  applying: boolean;
  generating?: boolean;
  templateName: string;
  /** Backend Mode-1 template jobs — bullet slot counts only. Company/role/dates come from the AI draft. */
  templateJobs?: ResumeTemplateStructureJob[];
  /** Backend skillsSample — category slot count for the review label. */
  templateSkillsSample?: string;
  resumeFileBaseName: string;
  suggestedResumeBaseName: string;
  onResumeFileBaseNameChange: (value: string, options?: { markTouched?: boolean }) => void;
  onResumeFileBaseNameReset?: () => void;
  applyLabel?: string;
  generationKey: number;
  fillHiddenJobFields?: boolean;
  onFillHiddenJobFieldsChange?: (enabled: boolean) => void;
  /** Hide the fixed Apply dock while a preview or dialog is open above the page. */
  dockHidden?: boolean;
  /** Compact layout for side-by-side use inside the ATS modal */
  embedded?: boolean;
  regenerateChanges?: ResumeFieldChange[];
  regenerateFeedback?: FeedbackResolution | null;
  changedFieldIds?: Set<string>;
  onDismissRegenerateDiff?: () => void;
}

const PROJECT_FIELDS: Array<{ key: keyof ResumeProject; label: string }> = [
  { key: "businessChallenge", label: "Business Challenge" },
  { key: "assignedResponsibility", label: "Assigned Responsibility" },
  { key: "action", label: "Action" },
  { key: "result", label: "Result" },
];

const fieldClass =
  "w-full bg-white dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.10] hover:border-slate-300 dark:hover:border-white/[0.16] focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 rounded-xl px-4 py-3 text-slate-900 dark:text-white text-sm outline-none transition-all";

function getScrollContainer(start: HTMLElement | null): HTMLElement | Window {
  let node = start?.parentElement ?? null;
  while (node) {
    const { overflowY } = window.getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) {
      return node;
    }
    node = node.parentElement;
  }
  return window;
}

function readScrollTop(container: HTMLElement | Window): number {
  if (container instanceof Window) {
    return container.scrollY;
  }
  return container.scrollTop;
}

function writeScrollTop(container: HTMLElement | Window, top: number): void {
  if (container instanceof Window) {
    container.scrollTo(0, top);
    return;
  }
  container.scrollTop = top;
}

export default function ResumeContentReview({
  content,
  onChange,
  onApply,
  applying,
  generating = false,
  templateName,
  templateJobs = [],
  templateSkillsSample = "",
  resumeFileBaseName,
  suggestedResumeBaseName,
  onResumeFileBaseNameChange,
  onResumeFileBaseNameReset,
  applyLabel = "Apply to Resume",
  generationKey,
  fillHiddenJobFields,
  onFillHiddenJobFieldsChange,
  dockHidden = false,
  embedded = false,
  regenerateChanges = [],
  regenerateFeedback = null,
  changedFieldIds,
  onDismissRegenerateDiff,
}: ResumeContentReviewProps) {
  const [expandedExp, setExpandedExp] = useState<number | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const experienceSectionRef = useRef<HTMLDivElement>(null);
  const scrollRestoreRef = useRef<{ container: HTMLElement | Window; top: number } | null>(null);
  const titleHeadlineRef = useRef(extractResumeTitleHeadline(content.title));
  const contentRef = useRef(content);
  contentRef.current = content;

  useEffect(() => {
    setMounted(true);
  }, []);

  const copyBullet = useCallback((key: string, text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1800);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    setExpandedExp(null);
    titleHeadlineRef.current = extractResumeTitleHeadline(content.title);
  }, [generationKey, templateName]); // eslint-disable-line react-hooks/exhaustive-deps -- reset on new generation/template only

  useLayoutEffect(() => {
    const restore = scrollRestoreRef.current;
    if (!restore) return;
    scrollRestoreRef.current = null;
    writeScrollTop(restore.container, restore.top);
  }, [expandedExp]);

  function toggleExperience(index: number) {
    const container = getScrollContainer(experienceSectionRef.current);
    scrollRestoreRef.current = { container, top: readScrollTop(container) };
    setExpandedExp((current) => (current === index ? null : index));
  }

  function handleTitleBlur(nextTitle: string) {
    const previousHeadline = titleHeadlineRef.current;
    const synced = applyResumeTitleHeadlineChange(
      { ...contentRef.current, title: nextTitle },
      nextTitle,
      previousHeadline
    );
    titleHeadlineRef.current = extractResumeTitleHeadline(synced.title);
    onChange(synced);

    const nextHeadline = extractResumeTitleHeadline(synced.title);
    if (
      previousHeadline &&
      nextHeadline &&
      previousHeadline.toLowerCase() !== nextHeadline.toLowerCase()
    ) {
      const nextBaseName = synced.fileName?.trim()
        ? sanitizeResumeFileBaseName(synced.fileName)
        : replaceRoleInResumeFileBaseName(resumeFileBaseName, previousHeadline, nextHeadline);
      if (nextBaseName.trim()) {
        onResumeFileBaseNameChange(nextBaseName, { markTouched: false });
      }
    }
  }

  function updateExperience(index: number, patch: Partial<ResumeExperience>) {
    onChange({
      ...content,
      experiences: content.experiences.map((exp, i) => (i === index ? { ...exp, ...patch } : exp)),
    });
  }

  function updateBullet(expIndex: number, bulletIndex: number, value: string) {
    const current = content.experiences[expIndex].bullets ?? [];
    const slotCount = templateJobBulletSlotCount(templateJobs, expIndex, current.length);
    const nextLen = Math.max(current.length, slotCount, bulletIndex + 1);
    const bullets = Array.from({ length: nextLen }, (_, i) =>
      i === bulletIndex ? value : current[i] ?? ""
    );
    updateExperience(expIndex, { bullets });
  }

  function updateProject(expIndex: number, projectIndex: number, patch: Partial<ResumeProject>) {
    const projects = (content.experiences[expIndex].projects ?? []).map((project, i) =>
      i === projectIndex ? { ...project, ...patch } : project
    );
    updateExperience(expIndex, { projects });
  }

  const projectMode = isProjectLayout(content.layout);

  const experienceValid = (exp: ResumeExperience) => {
    // Backend /resume/render requires non-empty dates on every experience.
    if (!exp.company.trim() || !exp.role.trim() || !exp.dates.trim()) return false;
    if (projectMode || exp.projects?.length) {
      return (exp.projects ?? []).some(
        (p) =>
          p.name.trim() &&
          (p.businessChallenge.trim() || p.action.trim()) &&
          p.assignedResponsibility.trim() &&
          p.result.trim()
      );
    }
    return exp.bullets.some((b) => b.trim());
  };

  const applyBlockers: string[] = [];
  if (!resumeFileBaseName.trim()) {
    applyBlockers.push("Add an expected resume file name");
  }
  if (!content.title.trim()) {
    applyBlockers.push("Add a resume title");
  }
  if (!content.summary.trim()) {
    applyBlockers.push("Add a professional summary");
  }
  if (isResumeSkillsEmpty(content.skills)) {
    applyBlockers.push("Add skillsets before applying");
  }
  const invalidExperienceIndexes = content.experiences
    .map((exp, index) => (experienceValid(exp) ? -1 : index + 1))
    .filter((index) => index > 0);
  if (invalidExperienceIndexes.length > 0) {
    applyBlockers.push(
      invalidExperienceIndexes.length === 1
        ? `Fill in experience #${invalidExperienceIndexes[0]} (company, role, dates, and bullets/projects)`
        : `Fill in experiences #${invalidExperienceIndexes.join(", ")} (company, role, dates, and bullets/projects)`
    );
  }

  const canApply = applyBlockers.length === 0;

  const showNameReset =
    Boolean(onResumeFileBaseNameReset) &&
    suggestedResumeBaseName &&
    resumeFileBaseName.trim() !== suggestedResumeBaseName.trim();

  const changedRing = (fieldId: string) =>
    changedFieldIds?.has(fieldId)
      ? "ring-2 ring-amber-400/50 border-amber-400/40"
      : "";
  const skillsMap = normalizeResumeSkills(content.skills);
  const skillCategoryCount = countResumeSkillCategories(skillsMap);
  const skillItemCount = countResumeSkillItems(skillsMap);
  const skillEntries = Object.entries(skillsMap);
  const templateSkillSlots = countTemplateSkillCategories(templateSkillsSample);
  const summaryWordCount = content.summary.split(/\s+/).filter(Boolean).length;

  const updateSkillsMap = (next: ResumeSkillsMap) => {
    onChange({ ...content, skills: normalizeResumeSkills(next) });
  };

  const renameSkillCategory = (oldKey: string, nextKeyRaw: string) => {
    const nextKey = nextKeyRaw.trim();
    if (!nextKey || nextKey === oldKey) return;
    const next: ResumeSkillsMap = {};
    for (const [key, items] of Object.entries(skillsMap)) {
      if (key === oldKey) next[nextKey] = items;
      else next[key] = items;
    }
    updateSkillsMap(next);
  };

  const updateSkillItemsText = (category: string, text: string) => {
    const items = text
      .split(/[,;\n]/)
      .map((part) => part.trim())
      .filter(Boolean);
    updateSkillsMap({ ...skillsMap, [category]: items });
  };

  const removeSkillItem = (category: string, index: number) => {
    const items = [...(skillsMap[category] ?? [])];
    items.splice(index, 1);
    updateSkillsMap({ ...skillsMap, [category]: items });
  };

  const applyBarInner = (
    <>
      {typeof fillHiddenJobFields === "boolean" && onFillHiddenJobFieldsChange ? (
        <div className="mb-3">
          <ResumeFillHiddenJobFieldsToggle
            id={embedded ? "resume-apply-fill-hidden-job-fields-embedded" : "resume-apply-fill-hidden-job-fields"}
            checked={fillHiddenJobFields}
            onChange={onFillHiddenJobFieldsChange}
            disabled={applying || generating}
          />
        </div>
      ) : null}
      <button
        type="button"
        onClick={onApply}
        disabled={applying || generating || !canApply}
        title={
          !canApply
            ? applyBlockers.join(". ")
            : generating
              ? "Wait for generation to finish"
              : undefined
        }
        className="relative z-10 w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-tomato-600 to-sun-400 hover:from-tomato-500 hover:to-sun-300 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-lg shadow-orange-500/25 transition-all pointer-events-auto"
      >
        {applying ? (
          <>
            <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden="true">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Rendering on server…
          </>
        ) : (
          <>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            {applyLabel}
          </>
        )}
      </button>
      {!canApply && applyBlockers.length > 0 && (
        <p className="text-xs text-amber-600 dark:text-amber-400 text-center mt-2" role="status">
          {applyBlockers[0]}
          {applyBlockers.length > 1 ? ` · +${applyBlockers.length - 1} more` : ""}
        </p>
      )}
    </>
  );

  return (
    <div className={embedded ? "space-y-4" : "space-y-6"}>
      {(regenerateChanges.length > 0 || regenerateFeedback) && (
        <ResumeRegenerateDiffPanel
          changes={regenerateChanges}
          feedback={regenerateFeedback}
          onDismiss={onDismissRegenerateDiff}
        />
      )}

      <div className={`grid grid-cols-1 ${embedded ? "" : "lg:grid-cols-2"} gap-4`}>
        <div className={`${embedded ? "" : "lg:col-span-2"} rounded-2xl border border-orange-500/20 bg-blue-500/[0.05] px-5 py-4`}>
          <div>
            <div>
              <p className="text-sm font-semibold text-orange-800 dark:text-blue-200">AI draft — edit before applying</p>
              <p className="text-xs text-orange-700/70 dark:text-orange-300/70 mt-0.5">
                Template: <span className="font-medium">{templateName}</span>
                {regenerateChanges.length > 0 ? (
                  <span> · {regenerateChanges.length} change{regenerateChanges.length === 1 ? "" : "s"} from last draft</span>
                ) : (
                  <span> · Nothing saves until you apply below</span>
                )}
              </p>
            </div>
          </div>
        </div>

        {content.businessDomain ? (
          <div className={embedded ? "" : "lg:col-span-2"}>
            <ResumeBusinessDomainSection domain={content.businessDomain} />
          </div>
        ) : null}

        {content.rankList ? (
          <div className={embedded ? "" : "lg:col-span-2"}>
            <ResumeRankListSection rankList={content.rankList} />
          </div>
        ) : null}

        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/50 dark:bg-white/[0.02] p-5">
          <label htmlFor="resume-title" className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white mb-2">
            <span className="w-6 h-6 rounded-md bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center text-xs">T</span>
            Resume title
          </label>
          <MarkdownBoldTextarea
            id="resume-title"
            value={content.title}
            onChange={(title) => onChange({ ...content, title })}
            onBlur={handleTitleBlur}
            className={`${fieldClass} ${changedRing("title")}`}
            rows={1}
            placeholder="Senior Engineer | React | AWS"
          />
          <p className="mt-2 text-xs text-slate-400">
            Changing the main role (before the first |) updates the summary, the first company title, and the file name.
          </p>
        </div>

        <div className={`${embedded ? "" : "lg:col-span-2"} rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/50 dark:bg-white/[0.02] p-5`}>
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white mb-2">
            <span className="w-6 h-6 rounded-md bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center text-xs">S</span>
            Skillsets
          </div>
          <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span>
              {templateSkillSlots > 0
                ? `${skillCategoryCount} / ${templateSkillSlots} template categor${templateSkillSlots === 1 ? "y" : "ies"}`
                : `${skillCategoryCount} categor${skillCategoryCount === 1 ? "y" : "ies"}`}
            </span>
            <span>{skillItemCount} items total</span>
          </div>
          <div className={`space-y-4 ${changedRing("skills")}`}>
            {skillEntries.length === 0 ? (
              <p className="text-sm text-slate-400">No skill categories yet — regenerate or wait for the AI draft.</p>
            ) : (
              skillEntries.map(([category, items]) => (
                <div
                  key={category}
                  className="rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] px-4 py-3"
                >
                  <input
                    type="text"
                    aria-label={`Skill category ${category}`}
                    defaultValue={category}
                    key={`cat-${category}`}
                    onBlur={(event) => renameSkillCategory(category, event.target.value)}
                    className="mb-2 w-full bg-transparent text-sm font-semibold text-slate-900 dark:text-white outline-none border-b border-transparent focus:border-orange-500/40 pb-1"
                  />
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {(items ?? []).map((item, itemIndex) => (
                      <button
                        key={`${category}-${item}-${itemIndex}`}
                        type="button"
                        title="Remove skill"
                        onClick={() => removeSkillItem(category, itemIndex)}
                        className="inline-flex items-center gap-1 rounded-md bg-violet-500/10 text-violet-800 dark:text-violet-200 px-2 py-0.5 text-xs hover:bg-violet-500/20 transition-colors"
                      >
                        {item}
                        <span aria-hidden className="opacity-50">×</span>
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    aria-label={`Edit items for ${category}`}
                    defaultValue={(items ?? []).join(", ")}
                    key={`${category}-${(items ?? []).join("|")}`}
                    onBlur={(event) => updateSkillItemsText(category, event.target.value)}
                    placeholder="TypeScript, React, Next.js"
                    className={`${fieldClass} text-xs py-2`}
                  />
                </div>
              ))
            )}
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Categories come from the AI skills object keys. Edit labels or comma-separated items as needed.
          </p>
        </div>

        <div className={`${embedded ? "" : "lg:col-span-2"} rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/50 dark:bg-white/[0.02] p-5`}>
          <label htmlFor="resume-summary" className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white mb-2">
            <span className="w-6 h-6 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xs">∑</span>
            Summary
          </label>
          <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span>{summaryWordCount} words</span>
            <span>2-4 focused sentences is easiest to review</span>
            <span>Use Ctrl/Cmd+B for key terms</span>
          </div>
          <MarkdownBoldTextarea
            id="resume-summary"
            value={content.summary}
            onChange={(summary) => onChange({ ...content, summary })}
            className={`${fieldClass} min-h-[220px] resize-y text-[17px] leading-7 ${changedRing("summary")}`}
            rows={8}
            minHeight={220}
            maxHeight={520}
            placeholder="Write a concise, JD-targeted professional summary..."
          />
        </div>
      </div>

      <div ref={experienceSectionRef}>
        <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
          <span className="w-6 h-6 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center text-xs">E</span>
          Experience ({content.experiences.length})
        </h4>
        <div className="space-y-2">
          {content.experiences.map((exp, index) => {
            const open = expandedExp === index;
            const templateJob = templateJobs[index];
            // Company / role / dates come from the AI draft (and user edits), not structure.
            // Structure is only authoritative for bullet slot counts.
            const displayCompany = exp.company;
            const displayRole = exp.role;
            const displayDates = exp.dates;
            const slotCount = templateJobBulletSlotCount(
              templateJobs,
              index,
              exp.bullets.length
            );
            const filledBullets = exp.bullets.filter((b) => b.trim()).length;
            const bulletEditors =
              slotCount > exp.bullets.length
                ? [
                    ...exp.bullets,
                    ...Array.from({ length: slotCount - exp.bullets.length }, () => ""),
                  ]
                : exp.bullets;
            return (
              <div key={`exp-${index}`} className="rounded-2xl border border-slate-200 dark:border-white/[0.08] overflow-hidden bg-white dark:bg-white/[0.02] [overflow-anchor:none]">
                <button
                  type="button"
                  onClick={() => toggleExperience(index)}
                  className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                  aria-expanded={open}
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">
                      {displayRole && displayCompany
                        ? displayDates
                          ? `${displayRole}, ${displayCompany}, ${displayDates}`
                          : `${displayRole}, ${displayCompany}`
                        : displayCompany || "Company"}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {projectMode || exp.projects?.length
                        ? `${exp.projects?.length ?? 0} project${(exp.projects?.length ?? 0) === 1 ? "" : "s"}`
                        : templateJob
                          ? `${filledBullets} / ${slotCount} template bullet slot${slotCount === 1 ? "" : "s"}`
                          : `${exp.bullets.length} bullet${exp.bullets.length === 1 ? "" : "s"}`}
                    </p>
                  </div>
                  <svg className={`w-5 h-5 text-slate-400 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                {open && (
                  <div className="px-5 pb-5 pt-0 space-y-3 border-t border-slate-100 dark:border-white/[0.06] [overflow-anchor:none]">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4">
                      <div className="sm:col-span-2">
                        <p className="text-xs font-medium text-slate-500 mb-1">Company</p>
                        <MarkdownBoldTextarea
                          id={`exp-${index}-company`}
                          value={exp.company}
                          onChange={(company) => updateExperience(index, { company })}
                          className={`${fieldClass} ${changedRing(`exp-${index}-company`)}`}
                          rows={1}
                          placeholder="Company name"
                          aria-label={`Company for experience ${index + 1}`}
                        />
                      </div>
                      <div>
                        <p className="text-xs font-medium text-slate-500 mb-1">
                          Role / title
                        </p>
                        <MarkdownBoldTextarea
                          id={`exp-${index}-role`}
                          value={exp.role}
                          onChange={(role) => updateExperience(index, { role })}
                          className={`${fieldClass} ${changedRing(`exp-${index}-role`)}`}
                          rows={1}
                          placeholder="Senior Java Engineer | Spring Boot"
                          aria-label={`Role for ${displayCompany || `experience ${index + 1}`}`}
                        />
                      </div>
                      <div>
                        <p className="text-xs font-medium text-slate-500 mb-1">Dates</p>
                        <MarkdownBoldTextarea
                          id={`exp-${index}-dates`}
                          value={exp.dates}
                          onChange={(dates) => updateExperience(index, { dates })}
                          className={`${fieldClass} ${changedRing(`exp-${index}-dates`)}`}
                          rows={1}
                          placeholder="01/2020 – 12/2023"
                          aria-label={`Dates for ${displayCompany || `experience ${index + 1}`}`}
                        />
                      </div>
                    </div>
                    {projectMode || exp.projects?.length ? (
                      <div className="space-y-4">
                        {(exp.projects ?? []).map((project, projectIndex) => (
                          <div
                            key={`exp-${index}-project-${projectIndex}`}
                            className="rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/80 dark:bg-white/[0.02] p-4 space-y-3"
                          >
                            <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                              Project {projectIndex + 1}
                            </p>
                            <div>
                              <p className="text-xs font-medium text-slate-500 mb-1">
                                Project name
                              </p>
                              <p className="text-sm font-semibold text-slate-900 dark:text-white px-1">{project.name}</p>
                            </div>
                            {PROJECT_FIELDS.map(({ key, label }) => (
                              <div key={`${index}-${projectIndex}-${key}`}>
                                <p className="text-xs font-medium text-slate-500 mb-1">{label}</p>
                                <MarkdownBoldTextarea
                                  id={`exp-${index}-project-${projectIndex}-${key}`}
                                  value={project[key]}
                                  onChange={(value) => updateProject(index, projectIndex, { [key]: value })}
                                  className={`${fieldClass} min-h-[72px] resize-y leading-relaxed ${changedRing(`exp-${index}-proj-${projectIndex}-${key}`)}`}
                                  rows={2}
                                  placeholder={label}
                                  aria-label={`${label} for project ${projectIndex + 1} at ${displayCompany}`}
                                />
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div>
                        <p className="text-xs font-medium text-slate-500 mb-2">
                          Achievement bullets{" "}
                          <span className="font-normal text-slate-400">
                            ({templateJob ? `${filledBullets} filled / ${slotCount} slots` : exp.bullets.length})
                          </span>
                        </p>
                        <div className="space-y-3">
                          {bulletEditors.map((bullet, bulletIndex) => (
                            <div
                              key={`exp-${index}-bullet-${bulletIndex}`}
                              className="flex gap-3 items-start rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/80 dark:bg-white/[0.02] p-3"
                            >
                              <span
                                className="shrink-0 w-7 h-7 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center text-xs font-bold mt-1.5"
                                aria-hidden="true"
                              >
                                {bulletIndex + 1}
                              </span>
                              <MarkdownBoldTextarea
                                id={`exp-${index}-bullet-${bulletIndex}`}
                                value={bullet}
                                onChange={(value) => updateBullet(index, bulletIndex, value)}
                                className={`${fieldClass} flex-1 min-h-[72px] resize-y leading-relaxed ${changedRing(`exp-${index}-bullet-${bulletIndex}`)}`}
                                rows={2}
                                placeholder={`Achievement ${bulletIndex + 1}`}
                                aria-label={`Bullet ${bulletIndex + 1} for ${exp.company}`}
                              />
                              <button
                                type="button"
                                onClick={() => copyBullet(`${index}-${bulletIndex}`, bullet)}
                                title="Copy bullet"
                                className="shrink-0 mt-1.5 w-7 h-7 rounded-lg flex items-center justify-center border transition-all
                                  border-slate-200 dark:border-white/[0.10]
                                  bg-white dark:bg-white/[0.04]
                                  text-slate-400 hover:text-orange-600 dark:hover:text-orange-400
                                  hover:border-blue-400 dark:hover:border-orange-500
                                  hover:bg-blue-50 dark:hover:bg-orange-500/10"
                              >
                                {copiedKey === `${index}-${bulletIndex}` ? (
                                  <svg className="w-3.5 h-3.5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                                  </svg>
                                ) : (
                                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                  </svg>
                                )}
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/50 dark:bg-white/[0.02] px-5 py-4">
        <label htmlFor="resume-file-name" className="text-xs font-medium text-slate-500 mb-2 block">
          Expected resume name
          {content.fileName?.trim() ? (
            <span className="font-normal text-slate-400"> · from AI</span>
          ) : content.title.trim() ? (
            <span className="font-normal text-slate-400"> · from resume title</span>
          ) : null}
        </label>
        <input
          id="resume-file-name"
          type="text"
          value={resumeFileBaseName}
          onChange={(e) => onResumeFileBaseNameChange(sanitizeResumeFileBaseName(e.target.value), { markTouched: true })}
          className={`${fieldClass} font-mono`}
          placeholder="Franco_Torrez_Senior_Software_Engineer_React,AWS"
          spellCheck={false}
          autoComplete="off"
        />
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
          <span>
            Saved as <span className="font-mono text-slate-500 dark:text-slate-300">{resumeFileBaseName.trim() || "resume"}.docx</span>
          </span>
          {showNameReset && (
            <button
              type="button"
              onClick={onResumeFileBaseNameReset}
              className="text-orange-600 dark:text-orange-400 hover:underline font-medium"
            >
              Reset to suggested
            </button>
          )}
        </div>
      </div>

      {embedded ? (
        <div className="sticky bottom-0 z-10 -mx-4 sm:-mx-5 mt-2 border-t border-slate-200 dark:border-white/[0.10] bg-white/95 dark:bg-warm-900/95 backdrop-blur-md px-4 sm:px-5 py-4">
          {applyBarInner}
        </div>
      ) : (
        <>
          {/* Keep last fields scrollable above the fixed dock */}
          <div className="h-72" aria-hidden />
          {mounted && !dockHidden
            ? createPortal(
                <div
                  role="region"
                  aria-label="Apply resume changes"
                  className="pointer-events-auto fixed inset-x-0 bottom-0 z-[105] border-t border-slate-200 dark:border-white/[0.12] bg-white dark:bg-warm-900 shadow-[0_-8px_30px_rgba(15,23,42,0.12)] dark:shadow-[0_-8px_30px_rgba(0,0,0,0.45)]"
                >
                  <div className="relative z-10 mx-auto w-full max-w-[70vw] px-4 py-4 sm:px-6 lg:px-8 pr-28 sm:pr-36">
                    {applyBarInner}
                  </div>
                </div>,
                document.body
              )
            : null}
        </>
      )}
    </div>
  );
}
