"use client";

import Link from "next/link";
import { useCallback, useRef, useState, type KeyboardEvent } from "react";
import ResumeFromJobPanel from "@/components/sections/ResumeFromJobPanel";
import ResumeGenerator from "@/components/sections/ResumeGenerator";
import ResumeTemplatePreviewButton from "@/components/ui/ResumeTemplatePreviewButton";
import ResumeWorkspaceFabs, {
  type ResumeWorkspaceFabActions,
} from "@/components/ui/ResumeWorkspaceFabs";
import { useAuth } from "@/context/AuthContext";
import { useUserProfileAssets } from "@/hooks/useUserProfileAssets";
import { AUTH_LINKS } from "@/lib/constants";
import { ui } from "@/lib/ui-styles";

type BuilderTab = "from-job" | "generator";

const BUILDER_TABS: Array<{ id: BuilderTab; label: string; hint: string; icon: string }> = [
  {
    id: "generator",
    label: "Manual input",
    hint: "Enter job details step by step",
    icon: "M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z",
  },
  {
    id: "from-job",
    label: "One-click",
    hint: "Job link to PDF",
    icon: "M13 10V3L4 14h7v7l9-11h-7z",
  },
];

export default function ResumeBuilder() {
  const { user } = useAuth();
  const { template, prompt, loading, error } = useUserProfileAssets(user?.id);
  const [activeTab, setActiveTab] = useState<BuilderTab>("generator");
  const tabRefs = useRef<Partial<Record<BuilderTab, HTMLButtonElement | null>>>({});
  const [fabBySource, setFabBySource] = useState<
    Partial<Record<BuilderTab, ResumeWorkspaceFabActions | null>>
  >({});

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % BUILDER_TABS.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + BUILDER_TABS.length) % BUILDER_TABS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = BUILDER_TABS.length - 1;
    else return;
    event.preventDefault();
    const tab = BUILDER_TABS[next].id;
    setActiveTab(tab);
    tabRefs.current[tab]?.focus();
  };

  const reportFabActions = useCallback((source: BuilderTab, actions: ResumeWorkspaceFabActions | null) => {
    setFabBySource((prev) => {
      if (prev[source] === actions) return prev;
      return { ...prev, [source]: actions };
    });
  }, []);

  const reportFromJobFabs = useCallback(
    (actions: ResumeWorkspaceFabActions | null) => reportFabActions("from-job", actions),
    [reportFabActions]
  );
  const reportGeneratorFabs = useCallback(
    (actions: ResumeWorkspaceFabActions | null) => reportFabActions("generator", actions),
    [reportFabActions]
  );

  const activeFabs = fabBySource[activeTab] ?? null;

  return (
    <section className={`relative overflow-x-hidden ${ui.pageSection}`}>
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute left-1/2 top-0 h-[420px] w-[900px] -translate-x-1/2 rounded-full bg-orange-500/8 blur-[120px]" />
        <div className="absolute bottom-0 right-0 h-[300px] w-[500px] rounded-full bg-orange-600/6 blur-[100px]" />
      </div>

      <div className="relative mx-auto w-full max-w-[70vw] px-4 sm:px-6 lg:px-8">
        <div className={`overflow-x-hidden ${ui.card} shadow-card dark:shadow-card-dark p-0 sm:p-0`}>
          <div className="border-b border-orange-200/60 bg-gradient-to-r from-orange-50/90 via-warm-50/80 to-amber-50/60 px-6 py-6 dark:border-orange-500/10 dark:from-warm-900/80 dark:via-warm-900/60 dark:to-orange-950/40 sm:px-8 sm:py-7">
            <p className="text-xs font-semibold uppercase tracking-wider text-orange-600 dark:text-orange-400">
              {activeTab === "generator" ? "Step 1 · Your template" : "Your template"}
            </p>
            {loading ? (
              <p className="mt-2 text-sm text-slate-500">Loading your profile template…</p>
            ) : template ? (
              <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white break-all">{template.fileName}</h3>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    This is your uploaded resume template. Update it from your{" "}
                    <Link href={AUTH_LINKS.dashboard} className="text-blue-500 hover:text-orange-400">
                      dashboard profile
                    </Link>
                    .
                  </p>
                </div>
                <ResumeTemplatePreviewButton
                  fileName={template.fileName}
                  templateBase64={template.templateBase64}
                  templateId={template.templateId}
                  className="shrink-0 self-start"
                />
              </div>
            ) : (
              <div className="mt-2">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">No template uploaded</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Upload a .docx template on your{" "}
                  <Link href={AUTH_LINKS.dashboard} className="text-blue-500 hover:text-orange-400">
                    dashboard profile
                  </Link>{" "}
                  or during onboarding before generating resumes.
                </p>
              </div>
            )}
            {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
          </div>

          <div className="px-6 py-8 sm:px-8 sm:py-10">
            <div
              role="tablist"
              aria-label="Resume creation method"
              className="mb-8 grid grid-cols-2 gap-1 rounded-xl border border-orange-200/70 bg-white/78 p-1 dark:border-orange-500/15 dark:bg-warm-900/82"
            >
              {BUILDER_TABS.map((tab, index) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      tabRefs.current[tab.id] = el;
                    }}
                    id={`resume-builder-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls={`resume-builder-panel-${tab.id}`}
                    aria-label={tab.label}
                    title={`${tab.label} · ${tab.hint}`}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setActiveTab(tab.id)}
                    onKeyDown={(event) => handleTabKeyDown(event, index)}
                    className={`flex min-w-0 items-center justify-center rounded-lg px-3 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/60 ${
                      selected
                        ? "bg-gradient-to-r from-orange-500/90 to-amber-400/85 text-white shadow-sm"
                        : "text-stone-700 hover:bg-orange-500/[0.08] hover:text-stone-900 dark:text-stone-300 dark:hover:text-stone-50"
                    }`}
                  >
                    <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={tab.icon} />
                    </svg>
                  </button>
                );
              })}
            </div>

            {/* Both panels stay mounted so switching tabs keeps inputs and in-progress runs. */}
            <div
              id="resume-builder-panel-generator"
              role="tabpanel"
              aria-labelledby="resume-builder-tab-generator"
              hidden={activeTab !== "generator"}
            >
              {loading && !template && !prompt ? (
                <p className="text-sm text-slate-500">Loading your profile…</p>
              ) : (
                <ResumeGenerator
                  userTemplate={template}
                  userPrompt={prompt?.content ?? ""}
                  active={activeTab === "generator"}
                  onFabActionsChange={reportGeneratorFabs}
                />
              )}
            </div>

            <div
              id="resume-builder-panel-from-job"
              role="tabpanel"
              aria-labelledby="resume-builder-tab-from-job"
              hidden={activeTab !== "from-job"}
            >
              <ResumeFromJobPanel onFabActionsChange={reportFromJobFabs} />
            </div>
          </div>
        </div>
      </div>

      <ResumeWorkspaceFabs actions={activeFabs} />
    </section>
  );
}
