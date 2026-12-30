import { RefreshCw } from "lucide-react";
import type { DashboardResource, Repository } from "./dashboard-types";
import { IconButton, Surface } from "@/components/ui/primitives";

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
  refreshing = loading,
  selected,
  onSelect,
  onRefresh,
}: {
  result: DashboardResource<Repository[]> | null;
  loading: boolean;
  refreshing?: boolean;
  selected: string | null;
  onSelect: (name: string) => void;
  onRefresh: () => void;
}) {
  return (
    <Surface as="section" id="projects" aria-labelledby="projects-heading" className="min-w-0 p-5 sm:p-6">
      <div className="flex items-center justify-between gap-4">
        <h2 id="projects-heading" className="atlas-display text-xl font-semibold text-[var(--foreground)]">
          Projects
        </h2>
        <IconButton onClick={onRefresh} disabled={refreshing} aria-label="Refresh projects" className="-my-2 -mr-2">
          <RefreshCw aria-hidden="true" size={15} className={refreshing ? "animate-spin motion-reduce:animate-none" : ""} />
        </IconButton>
      </div>

      {loading || !result ? (
        <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]" aria-live="polite">
          Loading the projects. After a quiet time, the free server needs about a minute to start.
        </p>
      ) : result.status === "error" ? (
        <p className="mt-3 text-sm leading-relaxed text-[var(--muted-strong)]">{failureMessage(result.code)}</p>
      ) : result.data.length === 0 ? (
        <p className="mt-3 text-sm leading-relaxed text-[var(--muted-strong)]">
          No project is ready yet. A project appears here as soon as its code has been read.
        </p>
      ) : (
        <fieldset className="mt-3">
          <legend className="mb-3 text-sm text-[var(--muted)]">Your questions are about the project you choose here.</legend>
          {result.data.map(({ repo_name: name, points }) => (
            <label
              key={name}
              className="flex min-h-12 cursor-pointer items-center gap-3 border-t border-[var(--border)] px-2 py-2.5 transition-colors hover:bg-[var(--surface-hover)] has-[:checked]:bg-[var(--primary-soft)]"
            >
              <input
                type="radio"
                name="project"
                value={name}
                checked={name === selected}
                onChange={() => onSelect(name)}
                className="size-4 shrink-0 accent-[var(--primary)]"
              />
              <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:justify-between sm:gap-4">
                <span className="atlas-mono block break-words text-sm text-[var(--foreground)]">{name}</span>
                <span className="block shrink-0 text-sm tabular-nums text-[var(--muted-strong)]">
                  {points.toLocaleString("en-US")} pieces of code
                </span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
    </Surface>
  );
}
