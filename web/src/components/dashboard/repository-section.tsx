import { Database, FolderGit2 } from "lucide-react";
import type { DashboardResource, Repository } from "./dashboard-types";
import { CardHeader, Surface } from "@/components/ui/primitives";

function failureMessage(code: string): string {
  if (code === "BFF_DISABLED") return "This demo is switched off at the moment.";
  if (code === "UPSTREAM_NOT_CONFIGURED") return "The website is not connected to its server yet.";
  if (code === "UPSTREAM_UNAVAILABLE" || code === "UPSTREAM_TIMEOUT") {
    return "The server does not answer yet. It may be starting, that takes about a minute.";
  }
  return "The projects could not be loaded. Try again in a moment.";
}

export function RepositorySection({
  result,
  loading,
  selected,
  onSelect,
}: {
  result: DashboardResource<Repository[]> | null;
  loading: boolean;
  selected: string | null;
  onSelect: (name: string) => void;
}) {
  return (
    <Surface as="section" id="projects" aria-labelledby="projects-heading" className="min-w-0 scroll-mt-6">
      <CardHeader icon={Database} id="projects-heading" title="Projects" text="Choose the project for your questions" />
      <div className="px-5 py-5 sm:px-6">
      {loading || !result ? (
        <p className="text-sm leading-relaxed text-[var(--muted)]" aria-live="polite">
          Loading the projects. After a quiet time, the free server needs about a minute to start.
        </p>
      ) : result.status === "error" ? (
        <p className="text-sm leading-relaxed text-[var(--muted-strong)]">{failureMessage(result.code)}</p>
      ) : result.data.length === 0 ? (
        <p className="text-sm leading-relaxed text-[var(--muted-strong)]">
          No project is ready yet. A project appears here as soon as its code has been read.
        </p>
      ) : (
        <fieldset className="grid gap-2.5">
          <legend className="sr-only">Project for your questions</legend>
          {result.data.map(({ repo_name: name, points }) => (
            <label
              key={name}
              className="flex min-h-16 cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border)] px-3.5 py-2.5 transition-colors hover:border-[var(--control)] has-[:checked]:border-[var(--primary)] has-[:checked]:bg-[var(--primary-soft)]"
            >
              <input
                type="radio"
                name="project"
                value={name}
                checked={name === selected}
                onChange={() => onSelect(name)}
                className="size-4 shrink-0 accent-[var(--primary)]"
              />
              <FolderGit2 aria-hidden="true" size={18} className="shrink-0 text-[var(--muted-strong)]" />
              <span className="min-w-0 flex-1">
                <span className="atlas-mono block break-words text-sm font-medium text-[var(--foreground)]">{name}</span>
                <span className="mt-0.5 block text-sm tabular-nums text-[var(--muted-strong)]">
                  {points.toLocaleString("en-US")} pieces of code
                </span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      </div>
    </Surface>
  );
}
