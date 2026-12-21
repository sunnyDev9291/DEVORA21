"use client";

import { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_FILL_HIDDEN_JOB_FIELDS,
  FILL_HIDDEN_JOB_FIELDS_EVENT,
  FILL_HIDDEN_JOB_FIELDS_STORAGE_KEY,
  readStoredFillHiddenJobFields,
  storeFillHiddenJobFields,
} from "@/lib/resume-fill-hidden-job-fields";

/** Shared generate / Apply / one-click toggle. Defaults ON and persists in localStorage. */
export function useFillHiddenJobFields(): [boolean, (enabled: boolean) => void] {
  const [fillHiddenJobFields, setFillHiddenJobFields] = useState(DEFAULT_FILL_HIDDEN_JOB_FIELDS);

  useEffect(() => {
    setFillHiddenJobFields(readStoredFillHiddenJobFields());

    const sync = () => setFillHiddenJobFields(readStoredFillHiddenJobFields());
    const onCustom = (event: Event) => {
      const detail = (event as CustomEvent<boolean>).detail;
      if (typeof detail === "boolean") setFillHiddenJobFields(detail);
      else sync();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === FILL_HIDDEN_JOB_FIELDS_STORAGE_KEY || event.key === null) sync();
    };

    window.addEventListener(FILL_HIDDEN_JOB_FIELDS_EVENT, onCustom);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(FILL_HIDDEN_JOB_FIELDS_EVENT, onCustom);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const update = useCallback((enabled: boolean) => {
    setFillHiddenJobFields(enabled);
    storeFillHiddenJobFields(enabled);
  }, []);

  return [fillHiddenJobFields, update];
}
