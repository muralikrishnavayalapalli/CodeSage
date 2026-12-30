"use client";

import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { toRepositoryUrl } from "@/lib/github-url";
import { errorCode, errorMessage } from "@/lib/messages";
import { saveJob } from "@/lib/saved-job";
import { useGetConfigQuery, useStartIngestionMutation } from "@/lib/services/codesageApi";

export function AddProjectForm({ onAdded }: { onAdded: () => void }) {
  const [repoUrl, setRepoUrl] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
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
      onAdded();
    } catch (error) {
      const code = errorCode(error);
      setProblem(
        code === "INVALID_REQUEST" || (error as { status?: unknown }).status === 400
          ? "The server did not accept this project. Check the address."
          : errorMessage(error),
      );
    }
  }

  if (config?.ingestion === false) {
    return (
      <p className="leading-relaxed text-[var(--muted-strong)]">
        Adding projects is switched off in this demo. You can ask questions about the projects that are ready.
      </p>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor="github-repository-url" className="mb-2 block text-sm font-medium text-[var(--muted-strong)]">
        Address of a public GitHub project
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="github-repository-url"
          data-autofocus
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
  );
}
