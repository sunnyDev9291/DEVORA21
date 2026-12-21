import {
  resumeRankListEntries,
  type ResumeRankList,
} from "@/lib/resume-rank-list";

export default function ResumeRankListSection({
  rankList,
}: {
  rankList?: ResumeRankList | null;
}) {
  if (!rankList) return null;
  const entries = resumeRankListEntries(rankList);
  if (entries.length === 0) return null;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/50 dark:bg-white/[0.02] p-5">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white mb-3">
        <span className="w-6 h-6 rounded-md bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center text-xs">
          R
        </span>
        Rank list
      </div>
      <p className="mb-3 text-xs text-slate-400">
        Ranked technologies from the job posting. This is not written onto the resume.
      </p>
      <ol className="space-y-2">
        {entries.map(([key, value]) => (
          <li key={key} className="flex gap-3 text-sm text-slate-800 dark:text-slate-100">
            <span className="w-8 shrink-0 font-medium text-slate-500 dark:text-slate-400">{key}</span>
            <span className="whitespace-pre-wrap">{value}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
