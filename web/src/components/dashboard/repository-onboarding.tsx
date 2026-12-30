"use client";

import { useEffect, useRef, useState } from "react";
import { Check, GitBranch, LoaderCircle, OctagonX, TriangleAlert } from "lucide-react";
import { Button, CardHeader, Surface } from "@/components/ui/primitives";
import { toRepositoryUrl } from "@/lib/github-url";
import { errorCode, errorMessage, formatDuration, jobProblem } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { saveJob, useSavedJob, type SavedJob } from "@/lib/saved-job";
import {
  useGetConfigQuery,
  useGetIngestionStatusQuery,
  useStartIngestionMutation,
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
        <p className="atlas-mono min-w-0 break-all text-sm text-[var(--foreground)]">{job.repo_name}</p>
        <Button onClick={() => saveJob(null)} className="h-9">
          {isFinished ? "Close" : "Add another project"}
        </Button>
      </div>

      {!failed && (
        <ol className="mt-4 grid grid-cols-3 gap-2" aria-label="Progress">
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
            {status.chunks_stored !== null && `, ${status.chunks_stored.toLocaleString()} pieces of code`}. Select
            the project and open the chat.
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

export function RepositoryOnboarding({ onComplete }: { onComplete: () => void }) {
  const [repoUrl, setRepoUrl] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const job = useSavedJob();
  const { data: config } = useGetConfigQuery();
  const [startIngestion, { isLoading: starting }] = useStartIngestionMutation();

  async function submit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (starting) return;
    const url = toRepositoryUrl(repoUrl);
    if (!url) {
      setProblem("Enter a GitHub project, for example https://github.com/pallets/itsdangerous");
      return;
    }
    setProblem(null);
    try {
      const accepted = await startIngestion({ repo_url: url }).unwrap();
      saveJob({ job_id: accepted.job_id, repo_name: accepted.repo_name });
      setRepoUrl("");
    } catch (error) {
      const code = errorCode(error);
      setProblem(
        code === "INVALID_REQUEST" || (error as { status?: unknown }).status === 400
          ? "The server did not accept this project. Check the address."
          : errorMessage(error),
      );
    }
  }

  return (
    <Surface as="section" aria-labelledby="add-repository-heading" id="add-project" className="min-w-0 scroll-mt-6">
      <CardHeader
        icon={GitBranch}
        id="add-repository-heading"
        title="Add a project"
        text="CodeSage reads the code once, then you can ask"
      />
      <div className="px-5 py-5 sm:px-6">

      {job ? (
        <JobProgress key={job.job_id} job={job} onComplete={onComplete} />
      ) : config?.ingestion === false ? (
        <p className="text-sm leading-relaxed text-[var(--muted-strong)]">
          Adding projects is switched off in this demo. You can ask questions about the projects that are already indexed.
        </p>
      ) : (
        <form onSubmit={submit} noValidate>
          <label htmlFor="github-repository-url" className="mb-2 block text-sm font-medium text-[var(--muted-strong)]">
            Address of a public GitHub project
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="github-repository-url"
              type="text"
              inputMode="url"
              autoComplete="url"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="https://github.com/owner/repository"
              value={repoUrl}
              onChange={(event) => {
                setRepoUrl(event.target.value);
                setProblem(null);
              }}
              aria-invalid={Boolean(problem)}
              aria-describedby={problem ? "repository-url-error" : undefined}
              disabled={starting}
              className="h-11 w-full min-w-0 shrink-0 rounded-[var(--radius-md)] border border-[var(--control)] bg-[var(--surface-raised)] px-3 text-base text-[var(--foreground)] placeholder:text-[var(--muted)] sm:flex-1 sm:text-sm"
            />
            <Button type="submit" variant="primary" disabled={starting} className="h-11 px-5">
              {starting && <LoaderCircle aria-hidden="true" size={14} className="animate-spin motion-reduce:animate-none" />}
              Add project
            </Button>
          </div>
          {problem && (
            <p id="repository-url-error" role="alert" className="mt-2 text-sm text-[var(--destructive)]">
              {problem}
            </p>
          )}
        </form>
      )}
      </div>
    </Surface>
  );
}
