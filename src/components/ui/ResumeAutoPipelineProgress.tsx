"use client";

import {
  resumeAutoPipelinePercent,
  type ResumeAutoPipelineStep,
} from "@/lib/resume-auto-pipeline";

const STATE_STYLES: Record<
  ResumeAutoPipelineStep["state"],
  { dot: string; text: string; label: string }
> = {
  pending: {
    dot: "border-slate-300 bg-transparent dark:border-white/20",
    text: "text-slate-400 dark:text-slate-500",
    label: "Pending",
  },
  active: {
    dot: "border-orange-500 bg-orange-500 animate-pulse",
    text: "text-orange-700 dark:text-orange-300 font-semibold",
    label: "In progress",
  },
  done: {
    dot: "border-emerald-500 bg-emerald-500",
    text: "text-emerald-700 dark:text-emerald-300",
    label: "Done",
  },
  skipped: {
    dot: "border-amber-400 bg-amber-400",
    text: "text-amber-700 dark:text-amber-300",
    label: "Skipped",
  },
  error: {
    dot: "border-red-500 bg-red-500",
    text: "text-red-600 dark:text-red-300 font-semibold",
    label: "Failed",
  },
};

export default function ResumeAutoPipelineProgress({
  message,
  steps,
}: {
  message: string;
  steps: ResumeAutoPipelineStep[];
}) {
  const percent = resumeAutoPipelinePercent(steps);

  return (
    <div className="rounded-2xl border border-orange-500/20 bg-orange-500/[0.04] p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">{message}</p>
        <span className="shrink-0 text-sm font-bold tabular-nums text-orange-700 dark:text-orange-300">
          {percent}%
        </span>
      </div>
      <div
        className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/[0.08]"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Generate, render, download, and log progress"
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-tomato-600 to-sun-400 transition-[width] duration-500 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>
      <ol className="mt-5 space-y-2.5">
        {steps.map((step) => {
          const style = STATE_STYLES[step.state];
          return (
            <li key={step.key} className="flex items-center gap-3">
              <span className={`flex h-3.5 w-3.5 shrink-0 rounded-full border-2 ${style.dot}`} aria-hidden />
              <span className={`text-sm ${style.text}`}>{step.label}</span>
              <span className="sr-only">{style.label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
