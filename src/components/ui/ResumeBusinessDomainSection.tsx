import {
  BUSINESS_DOMAIN_FIELD_LABELS,
  type ResumeBusinessDomain,
} from "@/lib/resume-business-domain";

export default function ResumeBusinessDomainSection({
  domain,
}: {
  domain?: ResumeBusinessDomain | null;
}) {
  if (!domain) return null;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/50 dark:bg-white/[0.02] p-5">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white mb-3">
        <span className="w-6 h-6 rounded-md bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center text-xs">
          D
        </span>
        Business domain
      </div>
      <p className="mb-3 text-xs text-slate-400">
        Analysis from the job posting. This is not written onto the resume.
      </p>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {BUSINESS_DOMAIN_FIELD_LABELS.map(({ key, label }) => (
          <div key={key} className={key === "reasoning" ? "sm:col-span-2" : undefined}>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</dt>
            <dd className="mt-0.5 text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
              {domain[key] || "—"}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-3">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Sources</p>
        {domain.sources.length > 0 ? (
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-800 dark:text-slate-100">
            {domain.sources.map((source, index) => (
              <li key={`${source}-${index}`}>{source}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-0.5 text-sm text-slate-800 dark:text-slate-100">—</p>
        )}
      </div>
      {(domain.extras ?? []).length > 0 ? (
        <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(domain.extras ?? []).map((extra) => (
            <div key={extra.label} className="sm:col-span-2">
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{extra.label}</dt>
              <dd className="mt-0.5 text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                {extra.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}
