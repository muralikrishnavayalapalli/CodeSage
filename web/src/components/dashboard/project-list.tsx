import Link from "next/link";
import { FolderGit2 } from "lucide-react";
import { IconTile, Surface, buttonClass } from "@/components/ui/primitives";
import type { DashboardResource, Repository } from "./dashboard-types";

function failureMessage(code: string): string {
  if (code === "UPSTREAM_UNAVAILABLE" || code === "UPSTREAM_TIMEOUT") {
    return "The projects appear here as soon as the server is awake.";
  }
  return "The projects could not be loaded. Try again in a moment.";
}

export function ProjectList({
  result,
  onSelect,
}: {
  result: DashboardResource<Repository[]> | null;
  onSelect: (name: string) => void;
}) {
  if (!result || result.status === "error" || result.data.length === 0) {
    return (
      <Surface className="px-6 py-8 leading-relaxed text-[var(--muted-strong)]" aria-live="polite">
        {!result
          ? "Loading the projects. After a quiet time, the free server needs about a minute to start."
          : result.status === "error"
            ? failureMessage(result.code)
            : "No project is ready yet. A project appears here as soon as its code has been read."}
      </Surface>
    );
  }

  return (
    <Surface>
      <ul className="divide-y divide-[var(--border)]">
        {result.data.map(({ repo_name: name, points }) => (
          <li key={name} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:flex-nowrap sm:px-6">
            <IconTile icon={FolderGit2} />
            <div className="min-w-0 flex-1">
              <p className="break-words font-semibold leading-snug text-[var(--foreground)]">{name}</p>
              <p className="mt-0.5 text-sm tabular-nums text-[var(--muted)]">{points.toLocaleString("en-US")} pieces of code</p>
            </div>
            <Link
              href="/chat"
              aria-label={`Open ${name} in the chat`}
              onClick={() => onSelect(name)}
              className={buttonClass("quiet", "w-full sm:w-auto")}
            >
              Open in chat
            </Link>
          </li>
        ))}
      </ul>
    </Surface>
  );
}
