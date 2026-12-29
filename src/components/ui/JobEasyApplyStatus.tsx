"use client";

import { useEffect, useState } from "react";
import {
  checkJobEasyApply,
  isLinkedInHostUrl,
  type JobEasyApplyStatus as EasyApplyStatus,
} from "@/lib/job-easy-apply-api";

const EASY_APPLY_DEBOUNCE_MS = 400;

type Status = EasyApplyStatus | "checking";

const STATUS_UI: Record<Status, { label: string; className: string }> = {
  checking: {
    label: "Checking Easy Apply…",
    className:
      "border-slate-200 bg-slate-50 text-slate-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-400",
  },
  easy: {
    label: "Easy Apply",
    className:
      "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-200",
  },
  "not-easy": {
    label: "Not Easy Apply",
    className:
      "border-slate-300 bg-slate-100 text-slate-700 dark:border-white/15 dark:bg-white/[0.06] dark:text-slate-300",
  },
  unknown: {
    label: "Could not check Easy Apply",
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200",
  },
};

/** Debounced LinkedIn Easy Apply indicator for a job-link field. */
export default function JobEasyApplyStatus({ url, className }: { url: string; className?: string }) {
  const trimmed = url.trim();
  const target = isLinkedInHostUrl(trimmed) ? trimmed : "";
  const [result, setResult] = useState<{ url: string; status: Status } | null>(null);

  useEffect(() => {
    setResult(null);
    if (!target) return;

    const controller = new AbortController();
    let active = true;
    const timer = window.setTimeout(() => {
      setResult({ url: target, status: "checking" });
      checkJobEasyApply(target, controller.signal).then(
        (status) => {
          if (active) setResult(status ? { url: target, status } : null);
        },
        () => {
          if (active) setResult({ url: target, status: "unknown" });
        }
      );
    }, EASY_APPLY_DEBOUNCE_MS);

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [target]);

  if (!target || result?.url !== target) return null;
  const ui = STATUS_UI[result.status];

  return (
    <div className={className} role="status" aria-live="polite">
      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${ui.className}`}>
        {result.status === "checking" ? (
          <svg className="h-3 w-3 animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden="true">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        ) : null}
        {ui.label}
      </span>
    </div>
  );
}
