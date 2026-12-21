"use client";

type ResumeFillHiddenJobFieldsToggleProps = {
  checked: boolean;
  onChange: (enabled: boolean) => void;
  disabled?: boolean;
  id?: string;
};

/** Toggle whether Apply writes posting title/description into hidden DOCX fields. */
export default function ResumeFillHiddenJobFieldsToggle({
  checked,
  onChange,
  disabled = false,
  id = "fill-hidden-job-fields",
}: ResumeFillHiddenJobFieldsToggleProps) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 dark:border-white/[0.08] dark:bg-white/[0.03]"
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500/40 dark:border-white/20 dark:bg-warm-950"
      />
      <span className="text-sm text-slate-700 dark:text-slate-200">
        Add job title and job description to hidden template fields
        <span className="mt-0.5 block text-xs font-normal text-slate-500 dark:text-slate-400">
          When on, Apply writes the posting title and description into the template&apos;s hidden fields.
          When off, those hidden fields stay as they are in the uploaded template.
        </span>
      </span>
    </label>
  );
}
