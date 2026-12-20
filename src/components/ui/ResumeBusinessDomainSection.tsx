import type { ResumeBusinessDomain } from "@/lib/resume-business-domain";

const FIELD_ROWS: Array<{ key: keyof Omit<ResumeBusinessDomain, "sources">; label: string }> = [
  { key: "hiring_company", label: "Hiring company" },
  { key: "end_client", label: "End client" },
  { key: "primary_business_domain", label: "Primary business domain" },
  { key: "specific_subdomain", label: "Specific subdomain" },
  { key: "confidence", label: "Confidence" },
  { key: "reasoning", label: "Reasoning" },
];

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
        {FIELD_ROWS.map(({ key, label }) => (
          <div key={key} className={key === "reasoning" ? "sm:col-span-2" : undefined}>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</dt>
            <dd className="mt-0.5 text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
              {domain[key] || "—"}
            </dd>
          </div>
        ))}
      </dl>
      {domain.sources.length > 0 ? (
        <div className="mt-3">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Sources</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-800 dark:text-slate-100">
            {domain.sources.map((source, index) => (
              <li key={`${source}-${index}`}>{source}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
