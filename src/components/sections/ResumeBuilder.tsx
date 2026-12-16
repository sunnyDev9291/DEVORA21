"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import ResumeFromJobPanel from "@/components/sections/ResumeFromJobPanel";
import ResumeGenerator from "@/components/sections/ResumeGenerator";
import ResumeStepper from "@/components/sections/ResumeStepper";
import ResumeTemplatePreviewButton from "@/components/ui/ResumeTemplatePreviewButton";
import ResumeWorkspaceFabs, {
  type ResumeWorkspaceFabActions,
} from "@/components/ui/ResumeWorkspaceFabs";
import { useAuth } from "@/context/AuthContext";
import { useUserProfileAssets } from "@/hooks/useUserProfileAssets";
import { AUTH_LINKS } from "@/lib/constants";
import { ui } from "@/lib/ui-styles";

type FabSource = "from-job" | "generator";

export default function ResumeBuilder() {
  const { user } = useAuth();
  const { template, prompt, loading, error } = useUserProfileAssets(user?.id);
  const [wizardStep, setWizardStep] = useState(1);
  const [boardEpoch, setBoardEpoch] = useState(0);
  const [fabBySource, setFabBySource] = useState<
    Partial<Record<FabSource, ResumeWorkspaceFabActions | null>>
  >({});

  const reportFabActions = useCallback((source: FabSource, actions: ResumeWorkspaceFabActions | null) => {
    setFabBySource((prev) => {
      if (prev[source] === actions) return prev;
      return { ...prev, [source]: actions };
    });
  }, []);

  const activeFabs = useMemo(() => {
    const fromJob = fabBySource["from-job"];
    const generator = fabBySource.generator;
    const chatSource = fromJob?.showChat ? fromJob : generator?.showChat ? generator : null;
    const clearSource = generator?.showClear ? generator : fromJob?.showClear ? fromJob : null;
    if (!chatSource && !clearSource) return null;
    return {
      showClear: Boolean(clearSource?.showClear),
      clearDisabled: clearSource?.clearDisabled,
      onClear: clearSource?.onClear ?? (() => {}),
      showChat: Boolean(chatSource?.showChat),
      chatDisabled: chatSource?.chatDisabled,
      onOpenChat: chatSource?.onOpenChat ?? (() => {}),
    };
  }, [fabBySource]);

  return (
    <section className={`relative overflow-x-hidden ${ui.pageSection}`}>
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute left-1/2 top-0 h-[420px] w-[900px] -translate-x-1/2 rounded-full bg-orange-500/8 blur-[120px]" />
        <div className="absolute bottom-0 right-0 h-[300px] w-[500px] rounded-full bg-orange-600/6 blur-[100px]" />
      </div>

      <div className="relative mx-auto w-full max-w-[70vw] px-4 sm:px-6 lg:px-8">
        <ResumeStepper currentStep={wizardStep} />

        <div className={`overflow-x-hidden ${ui.card} shadow-card dark:shadow-card-dark p-0 sm:p-0`}>
          <div className="border-b border-orange-200/60 bg-gradient-to-r from-orange-50/90 via-warm-50/80 to-amber-50/60 px-6 py-6 dark:border-orange-500/10 dark:from-warm-900/80 dark:via-warm-900/60 dark:to-orange-950/40 sm:px-8 sm:py-7">
            <p className="text-xs font-semibold uppercase tracking-wider text-orange-600 dark:text-orange-400">
              Step 1 · Your template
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

          <div className="px-4 py-6 sm:px-6 sm:py-8">
            {loading && !template && !prompt ? (
              <p className="text-sm text-slate-500">Loading your profile…</p>
            ) : (
              <ResumeGenerator
                userTemplate={template}
                userPrompt={prompt?.content ?? ""}
                onWizardStepChange={setWizardStep}
                onFabActionsChange={(actions) => reportFabActions("generator", actions)}
                onResetBoard={() => setBoardEpoch((epoch) => epoch + 1)}
                leading={
                  <ResumeFromJobPanel
                    key={boardEpoch}
                    onFabActionsChange={(actions) => reportFabActions("from-job", actions)}
                  />
                }
              />
            )}
          </div>
        </div>
      </div>

      <ResumeWorkspaceFabs actions={activeFabs} />
    </section>
  );
}
