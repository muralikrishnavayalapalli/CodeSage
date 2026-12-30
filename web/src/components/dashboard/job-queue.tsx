"use client";

import { useEffect, useRef, useState } from "react";
import { Check, LoaderCircle, OctagonX, TriangleAlert } from "lucide-react";
import { Button, Surface } from "@/components/ui/primitives";
import { formatDuration, jobProblem } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { saveJob, useSavedJob, type SavedJob } from "@/lib/saved-job";
import {
  useGetIngestionStatusQuery,
  type IngestStatus,
} from "@/lib/services/codesageApi";

const RUNNING_INTERVAL_MS = 4_000;
const WAITING_INTERVAL_MS = 15_000; // a job can wait for hours, so ask less often

const STEPS = ["Waiting", "Indexing", "Ready"];

function stepOf(status: IngestStatus["status"] | undefined): number {
  if (status === "done") return 3;
  return status === "running" ? 1 : 0;
}

function JobProgress({ job, onComplete }: { job: SavedJob; onComplete: () => void }) {
  const [finished, setFinished] = useState(false);
  const [waiting, setWaiting] = useState(true);
  // currentData belongs to this job. data could still hold the job before it.
  const { currentData: status, error } = useGetIngestionStatusQuery(job.job_id, {
    pollingInterval: finished ? 0 : waiting ? WAITING_INTERVAL_MS : RUNNING_INTERVAL_MS,
    skipPollingIfUnfocused: true,
    refetchOnFocus: !finished,
    refetchOnMountOrArgChange: true,
  });
  const unknown = Boolean(error) && (error as { status?: unknown }).status === 404;
  const isFinished = unknown || status?.status === "done" || status?.status === "error";
  const isWaiting = status ? status.status === "queued" : false;
  if (isFinished !== finished) setFinished(isFinished);
  if (isWaiting !== waiting) setWaiting(isWaiting);

  const reported = useRef(false);
  useEffect(() => {
    if (status?.status === "done" && !reported.current) {
      reported.current = true;
      onComplete();
    }
  }, [status?.status, onComplete]);

  const step = stepOf(status?.status);
  const failed = status?.status === "error" || unknown;
  const willRetry = status?.status === "queued" && Boolean(status.error);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 break-all text-lg font-semibold text-[var(--foreground)]">{job.repo_name}</p>
        <Button onClick={() => saveJob(null)} className="h-9">
          {isFinished ? "Close" : "Hide"}
        </Button>
      </div>

      {!failed && (
        <ol className="mt-6 grid grid-cols-3 gap-2" aria-label="Progress">
          {STEPS.map((label, index) => (
            <li
              key={label}
              aria-current={index === step ? "step" : undefined}
              className={`flex items-center gap-1.5 border-t-[3px] pt-2 text-sm ${
                index <= step
                  ? "border-[var(--primary)] font-medium text-[var(--foreground)]"
                  : "border-[var(--border-strong)] text-[var(--muted)]"
              }`}
            >
              {index < step ? (
                <Check aria-hidden="true" size={13} className="text-[var(--primary)]" />
              ) : index === step ? (
                <LoaderCircle aria-hidden="true" size={13} className="animate-spin text-[var(--primary)] motion-reduce:animate-none" />
              ) : null}
              {label}
            </li>
          ))}
        </ol>
      )}

      <div aria-live="polite" className="mt-3 text-sm leading-relaxed text-[var(--muted-strong)]">
        {unknown ? (
          <p>This job is no longer known to the server. Add the project again.</p>
        ) : !status ? (
          <p>Asking for the status…</p>
        ) : status.status === "queued" && !willRetry ? (
          <p>
            Waiting for the worker. On the free plan it starts only every few hours, unless it is
            started by hand. You can close this page, the job is saved.
          </p>
        ) : status.status === "running" ? (
          <p>{status.stage}</p>
        ) : status.status === "done" ? (
          <p>
            Ready
            {status.chunks_stored !== null && `, ${status.chunks_stored.toLocaleString()} pieces of code`}. You
            can ask questions about it now.
          </p>
        ) : null}
      </div>

      {(willRetry || status?.status === "error") && (
        <div
          role="alert"
          className={cn(
            "mt-3 flex gap-2.5 rounded-[var(--radius-md)] border px-3.5 py-3 text-sm leading-relaxed text-[var(--foreground)]",
            willRetry
              ? "border-[var(--warning-line)] bg-[var(--warning-soft)]"
              : "border-[var(--destructive-line)] bg-[var(--destructive-soft)]",
          )}
        >
          {willRetry ? (
            <TriangleAlert aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-[var(--warning)]" />
          ) : (
            <OctagonX aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-[var(--destructive)]" />
          )}
          <div className="min-w-0">
            <p>{jobProblem(status.error ?? "")}</p>
            <p className="mt-1">
              {willRetry
                ? `That was try ${status.attempts ?? 1} of ${status.max_attempts ?? 3}. The job stays in the queue and runs again with the next worker start.`
                : "All tries are used. Add the project again when the problem is solved."}
            </p>
            {status.error && (
              <details className="mt-2 text-xs text-[var(--muted-strong)]">
                <summary className="cursor-pointer">Technical details</summary>
                <p className="atlas-mono mt-1 break-words">{status.error.slice(0, 300)}</p>
              </details>
            )}
          </div>
        </div>
      )}

      {status && !failed && (
        <p className="mt-3 text-xs text-[var(--muted)]">
          {isWaiting ? "Waiting for" : status.status === "done" ? "Took" : "Running for"} {formatDuration(status.elapsed_s)}
        </p>
      )}
      {Boolean(error) && !unknown && (
        <p className="mt-2 text-xs text-[var(--warning)]">
          The status can&apos;t be loaded right now. This page tries again by itself.
        </p>
      )}
    </div>
  );
}

/** The server can only be asked about one known job, so this shows the last one of this browser. */
export function JobQueue({ onComplete }: { onComplete: () => void }) {
  const job = useSavedJob();
  return (
    <section aria-labelledby="queue-heading">
      <h2 id="queue-heading" className="atlas-display text-xl text-[var(--foreground)]">
        Being added
      </h2>
      <p className="mt-1 text-sm text-[var(--muted)]">The last project that you added in this browser</p>
      <Surface className="mt-5 px-4 py-6 sm:px-6">
        {job ? (
          <JobProgress key={job.job_id} job={job} onComplete={onComplete} />
        ) : (
          <p className="py-2 leading-relaxed text-[var(--muted-strong)]">Nothing is waiting.</p>
        )}
      </Surface>
    </section>
  );
}
