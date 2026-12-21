"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import ProfileFileUpload from "@/components/profile/ProfileFileUpload";
import UserAvatar from "@/components/ui/UserAvatar";
import Button from "@/components/ui/Button";
import ResumeTemplatePreviewButton from "@/components/ui/ResumeTemplatePreviewButton";
import { useAuth } from "@/context/AuthContext";
import { processAvatarFile } from "@/lib/avatar-image";
import { authApi, getApiErrorMessage } from "@/lib/auth-api";
import { APP_FEATURES } from "@/lib/constants";
import {
  ALL_JOB_CRAWL_PLATFORMS,
  JOB_CRAWL_PLATFORM_HINT,
  JOB_CRAWL_PLATFORM_LABEL,
  JOB_CRAWL_PLATFORM_PLACEHOLDER,
  JOB_CRAWL_PLATFORM_VALIDATOR,
  isJobCrawlUrlPlatform,
  mergeListingUrls,
  type JobCrawlPlatform,
} from "@/lib/builtin-crawl-types";
import { profileApi } from "@/lib/profile-api";
import { alignWritingPromptJsonTemplate } from "@/lib/resume-writing-prompt-shape";
import { readPromptFile, validateDocxFile } from "@/lib/profile-file";
import {
  cacheUploadedPrompt,
  cacheUploadedTemplate,
  loadStoredProfile,
  resolveAvatarUrl,
  resolveListingUrls,
  resolveUserNames,
  saveStoredProfile,
} from "@/lib/user-profile";
import type { User } from "@/types/auth";

const fieldClass =
  "w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500/40";

interface DashboardProfilePanelProps {
  user: User;
  onProfileUpdated?: () => void;
}

export default function DashboardProfilePanel({ user, onProfileUpdated }: DashboardProfilePanelProps) {
  const { isResumeBuilderEnabled } = useAuth();
  const stored = loadStoredProfile(user.id);
  const resolved = resolveUserNames(user, stored);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [firstName, setFirstName] = useState(resolved.firstName);
  const [lastName, setLastName] = useState(resolved.lastName);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState(resolveAvatarUrl(user, stored) ?? "");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [resumeTemplateFile, setResumeTemplateFile] = useState<File | null>(null);
  const [resumeTemplateFileName, setResumeTemplateFileName] = useState(
    stored.resumeTemplateFileName || user.resumeTemplateFileName || "",
  );
  const [promptFile, setPromptFile] = useState<File | null>(null);
  const [pendingPromptName, setPendingPromptName] = useState("");
  const [customPrompt, setCustomPrompt] = useState(stored.customPrompt);
  const [promptFileName, setPromptFileName] = useState(stored.promptFileName || user.promptFileName || "");
  const [promptVerified, setPromptVerified] = useState(
    () => Boolean((stored.customPrompt || "").trim())
  );
  const [listingUrls, setListingUrls] = useState<Record<JobCrawlPlatform, string>>(() =>
    mergeListingUrls(resolveListingUrls(user, stored))
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const nextStored = loadStoredProfile(user.id);
    const names = resolveUserNames(user, nextStored);
    setFirstName(names.firstName);
    setLastName(names.lastName);
    setAvatarPreviewUrl(resolveAvatarUrl(user, nextStored) ?? "");
    setResumeTemplateFileName(nextStored.resumeTemplateFileName || user.resumeTemplateFileName || "");
    setCustomPrompt(nextStored.customPrompt);
    setPromptFileName(nextStored.promptFileName || user.promptFileName || "");
    setPromptVerified(Boolean((nextStored.customPrompt || "").trim()));
    setPromptFile(null);
    setPendingPromptName("");
    setListingUrls(mergeListingUrls(resolveListingUrls(user, nextStored)));
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const remote = await profileApi.fetchPrompt();
        if (cancelled) return;
        if (remote.content.trim()) {
          setCustomPrompt(remote.content);
          setPromptFileName(remote.fileName || promptFileName);
          setPromptVerified(true);
          saveStoredProfile(user.id, {
            customPrompt: remote.content,
            promptFileName: remote.fileName,
          });
        } else {
          setPromptVerified(false);
        }
      } catch {
        // Keep local mirror; server may be unavailable.
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- verify once per user id
  }, [user.id]);

  async function handleAvatarFile(file: File) {
    setError("");
    setUploading(true);
    try {
      const { dataUrl } = await processAvatarFile(file);
      setAvatarFile(file);
      setAvatarPreviewUrl(dataUrl);
    } catch (err) {
      setError((err as Error).message || "Could not upload image.");
    } finally {
      setUploading(false);
    }
  }

  async function handleResumeTemplateFile(file: File) {
    setError("");
    setUploading(true);
    try {
      validateDocxFile(file);
      setResumeTemplateFile(file);
      setResumeTemplateFileName(file.name);
    } catch (err) {
      setError((err as Error).message || "Could not use that template.");
    } finally {
      setUploading(false);
    }
  }

  async function handlePromptFile(file: File) {
    setError("");
    setMessage("");
    setUploading(true);
    try {
      const content = await readPromptFile(file);
      setPromptFile(file);
      setPendingPromptName(file.name);
      setCustomPrompt(content);

      // Upload immediately so a new file is applied without waiting for Save profile.
      const result = await profileApi.uploadPromptFile(file, content);
      const toUse = result.uploadedContent.trim() || content.trim();
      setCustomPrompt(toUse);
      setPromptFileName(result.fileName || file.name);
      setPromptVerified(true);
      setPromptFile(null);
      setPendingPromptName("");
      await cacheUploadedPrompt(user.id, file, toUse);
      onProfileUpdated?.();
      setMessage(
        result.serverMatchesUpload
          ? "Prompt uploaded and verified."
          : "Prompt uploaded. Generation will use your new file (server still returned an older copy)."
      );
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Could not upload prompt file. Click Save profile to retry.")
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    for (const platform of ALL_JOB_CRAWL_PLATFORMS) {
      const value = listingUrls[platform]?.trim() ?? "";
      if (value && !JOB_CRAWL_PLATFORM_VALIDATOR[platform](value)) {
        setError(
          isJobCrawlUrlPlatform(platform)
            ? `Invalid ${JOB_CRAWL_PLATFORM_LABEL[platform]} listing URL.`
            : `Invalid ${JOB_CRAWL_PLATFORM_LABEL[platform]} country (e.g. Argentina).`
        );
        setSaving(false);
        return;
      }
    }

    const nextListingUrls = mergeListingUrls(listingUrls);
    const previousPromptFileName = promptFileName;
    const previousCustomPrompt = customPrompt;
    const previousVerified = promptVerified;

    // Persist non-prompt fields locally immediately; prompt only after server verify.
    saveStoredProfile(user.id, {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      avatarUrl: avatarPreviewUrl,
      listingUrls: nextListingUrls,
    });

    try {
      const updatedUser = await authApi.updateProfileWithFiles({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        avatarFile,
        avatarDataUrl: avatarPreviewUrl,
        resumeTemplateFile,
        // Prompt is uploaded + verified separately so we never mark success by filename alone.
        promptFile: null,
        listingUrls: nextListingUrls,
      });

      // JSON follow-up for listingUrls / names — never send empty customPrompt.
      try {
        await authApi.updateProfile({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          listingUrls: nextListingUrls,
        });
      } catch {
        // Multipart path may already have succeeded.
      }

      if (resumeTemplateFile) {
        const templateId = updatedUser.data.resumeTemplateId;
        await cacheUploadedTemplate(user.id, resumeTemplateFile, templateId);
        // Refresh id from dedicated template endpoint when profile PATCH omits it.
        if (!templateId) {
          const remote = await profileApi.fetchResumeTemplate().catch(() => null);
          if (remote?.templateId) {
            await cacheUploadedTemplate(user.id, resumeTemplateFile, remote.templateId);
          }
        }
      }

      const notes: string[] = ["Profile saved."];

      if (promptFile instanceof File) {
        try {
          const fileContent = customPrompt.trim() || (await readPromptFile(promptFile));
          const verified = await profileApi.uploadPromptFile(promptFile, fileContent);
          const toUse = verified.uploadedContent.trim() || fileContent.trim();
          setCustomPrompt(toUse);
          setPromptFileName(verified.fileName || promptFile.name);
          setPromptVerified(true);
          setPromptFile(null);
          setPendingPromptName("");
          await cacheUploadedPrompt(user.id, promptFile, toUse);
          notes.push(
            verified.serverMatchesUpload
              ? "Prompt uploaded."
              : "Prompt uploaded (using your new file locally)."
          );
        } catch (promptErr) {
          setPromptFile(null);
          setPendingPromptName("");
          setPromptFileName(previousPromptFileName);
          setCustomPrompt(previousCustomPrompt);
          setPromptVerified(previousVerified);
          setError(
            getApiErrorMessage(
              promptErr,
              "Prompt upload failed verification. The saved filename was not updated."
            )
          );
          setMessage(notes.join(" "));
          onProfileUpdated?.();
          return;
        }
      }

      onProfileUpdated?.();
      setMessage(notes.join(" "));
      setAvatarFile(null);
      setResumeTemplateFile(null);
    } catch (err) {
      const status = err instanceof Error && "status" in err ? (err as { status: number }).status : 0;
      if (status === 404 || status === 405 || status === 501) {
        if (resumeTemplateFile) await cacheUploadedTemplate(user.id, resumeTemplateFile);
        try {
          await authApi.updateProfile({ listingUrls: nextListingUrls });
          onProfileUpdated?.();
          setMessage("Crawl URLs saved to your account.");
        } catch {
          onProfileUpdated?.();
          setMessage("Saved on this device. (Backend profile API not available yet.)");
        }
        if (promptFile instanceof File) {
          setError(
            "Prompt was not uploaded to the server. Backend profile API is not available — resume generation from a job link will fail until a server prompt is stored."
          );
          setPromptFile(null);
          setPendingPromptName("");
        }
      } else {
        setError(getApiErrorMessage(err, "Could not save profile."));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="rounded-2xl border border-white/10 bg-navy-900/60 p-6 sm:p-8">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
        <div className="flex flex-col items-center gap-3">
          <UserAvatar
            firstName={firstName}
            lastName={lastName}
            email={user.email}
            avatarUrl={avatarPreviewUrl || user.avatar}
            size="lg"
          />
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleAvatarFile(file);
              e.target.value = "";
            }}
          />
          <Button
            type="button"
            variant="outline"
            disabled={uploading || saving}
            onClick={() => avatarInputRef.current?.click()}
          >
            {uploading ? "Uploading…" : "Change photo"}
          </Button>
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-medium uppercase tracking-wider text-slate-500">Your profile</h2>
          <p className="mt-1 text-sm text-slate-400">
            Your avatar, resume template, and prompt are private to your account.
          </p>
        </div>
      </div>

      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="firstName" className="mb-1.5 block text-xs font-medium text-slate-400">
            First name
          </label>
          <input
            id="firstName"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            className={fieldClass}
            autoComplete="given-name"
          />
        </div>
        <div>
          <label htmlFor="lastName" className="mb-1.5 block text-xs font-medium text-slate-400">
            Last name
          </label>
          <input
            id="lastName"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            className={fieldClass}
            autoComplete="family-name"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="email" className="mb-1.5 block text-xs font-medium text-slate-400">
            Email
          </label>
          <input id="email" value={user.email} readOnly className={`${fieldClass} opacity-70 cursor-not-allowed`} />
        </div>
      </div>

      <div id="crawl-urls" className="mt-8 scroll-mt-28 border-t border-white/10 pt-8">
        <h3 className="mb-1 text-sm font-semibold text-white">Job crawl settings</h3>
        <p className="mb-4 text-xs text-slate-500">
          Edit crawl listing URLs (or Himalayas / Get on Board / Jobicy / Jobgether country) here, then
          click{" "}
          <span className="font-semibold text-slate-300">Save profile</span>. They are stored on the
          backend for your account and used when running job crawls.
        </p>
        <div className="space-y-4">
          {ALL_JOB_CRAWL_PLATFORMS.map((platform) => {
            const countryOnly = !isJobCrawlUrlPlatform(platform);
            return (
            <div key={platform}>
              <label
                htmlFor={`profile-listing-${platform}`}
                className="mb-1.5 block text-xs font-medium text-slate-400"
              >
                {JOB_CRAWL_PLATFORM_LABEL[platform]}
                {countryOnly ? " country" : ""}
              </label>
              <input
                id={`profile-listing-${platform}`}
                type={countryOnly ? "text" : "url"}
                value={listingUrls[platform]}
                onChange={(e) =>
                  setListingUrls((current) => ({ ...current, [platform]: e.target.value }))
                }
                placeholder={JOB_CRAWL_PLATFORM_PLACEHOLDER[platform]}
                className={fieldClass}
                disabled={saving}
                spellCheck={false}
                autoComplete="off"
              />
              <p className="mt-1.5 text-[12px] text-slate-500">{JOB_CRAWL_PLATFORM_HINT[platform]}</p>
            </div>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => setListingUrls(mergeListingUrls(null))}
            className="rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/[0.05] disabled:opacity-50"
          >
            Reset to app defaults
          </button>
        </div>
      </div>

      <div className="mt-8 border-t border-white/10 pt-8">
        <h3 className="mb-1 text-sm font-semibold text-white">Resume template</h3>
        <p className="mb-4 text-xs text-slate-500">
          Upload your own .docx template. The resume builder uses this file — not shared frontend templates.
        </p>
        {resumeTemplateFileName && (
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <p className="text-xs text-emerald-300">Current: {resumeTemplateFileName}</p>
            <ResumeTemplatePreviewButton
              fileName={resumeTemplateFile?.name || resumeTemplateFileName}
              templateFile={resumeTemplateFile}
              templateBase64={
                resumeTemplateFile ? undefined : loadStoredProfile(user.id).resumeTemplateBase64
              }
              templateId={
                resumeTemplateFile ? undefined : loadStoredProfile(user.id).resumeTemplateId
              }
              size="sm"
            />
          </div>
        )}
        <ProfileFileUpload
          id="dashboard-resume-template"
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          label="Upload resume template"
          hint=".docx only · max 10 MB"
          fileName={resumeTemplateFile?.name}
          uploading={uploading}
          disabled={saving}
          onFile={handleResumeTemplateFile}
        />
      </div>

      <div className="mt-8 border-t border-white/10 pt-8">
        <h3 className="mb-1 text-sm font-semibold text-white">Writing prompt</h3>
        <p className="mb-4 text-xs text-slate-500">
          Upload a prompt file. You can review the content below — it is used when generating resumes.
        </p>
        <ProfileFileUpload
          id="dashboard-prompt-file"
          accept=".txt,.md,.json,text/plain,text/markdown,application/json"
          label="Replace prompt file"
          hint=".txt, .md, or .json with a content field · uploads as soon as you select a file"
          fileName={pendingPromptName || undefined}
          uploading={uploading}
          disabled={saving}
          onFile={handlePromptFile}
        />
        <p className="mt-3 text-xs text-slate-500">
          {pendingPromptName
            ? `Selected: ${pendingPromptName}`
            : promptVerified && promptFileName
              ? `Prompt uploaded · ${promptFileName}`
              : promptVerified
                ? "Prompt uploaded."
                : "No prompt uploaded yet."}
        </p>
        {customPrompt.trim() ? (
          <div className="mt-4">
            <label htmlFor="dashboard-prompt-content" className="mb-1.5 block text-xs font-medium text-slate-400">
              Prompt content
            </label>
            <textarea
              id="dashboard-prompt-content"
              readOnly
              value={alignWritingPromptJsonTemplate(customPrompt)}
              rows={12}
              className="w-full resize-y rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 font-mono text-xs leading-relaxed text-slate-200 outline-none focus:border-orange-500/40 focus:ring-2 focus:ring-orange-500/20"
            />
          </div>
        ) : null}
      </div>

      {error && (
        <div className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300" role="alert">
          {error}
        </div>
      )}
      {message && (
        <div className="mt-6 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200" role="status">
          {message}
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        <Button type="submit" disabled={saving || uploading}>
          {saving ? "Saving…" : "Save profile"}
        </Button>
        {isResumeBuilderEnabled && (
        <Link
          href={APP_FEATURES.resume.href}
          className="inline-flex items-center rounded-xl border border-white/10 px-4 py-2 text-sm font-semibold text-slate-200 transition-colors hover:bg-white/[0.05]"
        >
          Open resume builder
        </Link>
        )}
      </div>
    </form>
  );
}

