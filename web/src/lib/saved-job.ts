import { useMemo, useSyncExternalStore } from "react";

export type SavedJob = { job_id: string; repo_name: string };

const KEY = "codesage-job";
const CHANGE = "codesage-job-change";
let memory: string | null = null; // used when the browser blocks storage

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return memory;
  }
}

/** A job can wait for hours, so it must survive a reload and a visit to another page. */
export function saveJob(job: SavedJob | null): void {
  memory = job && JSON.stringify(job);
  try {
    if (memory) window.localStorage.setItem(KEY, memory);
    else window.localStorage.removeItem(KEY);
  } catch {
    // The job is still shown until the page is closed.
  }
  window.dispatchEvent(new Event(CHANGE));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useSavedJob(): SavedJob | null {
  const text = useSyncExternalStore(subscribe, read, () => null);
  return useMemo(() => {
    try {
      const job = JSON.parse(text ?? "null") as Partial<SavedJob> | null;
      return typeof job?.job_id === "string" && typeof job.repo_name === "string"
        ? { job_id: job.job_id, repo_name: job.repo_name }
        : null;
    } catch {
      return null;
    }
  }, [text]);
}
