"use client";

import Link from "next/link";
import { Menu, MessageSquare, RefreshCw } from "lucide-react";
import { MetricsSection } from "./metrics-section";
import { RepositoryOnboarding } from "./repository-onboarding";
import { RepositorySection } from "./repository-section";
import type { ConnectionState, DashboardResource, LatencyMetric, Repository } from "./dashboard-types";
import { Button, IconTile, buttonClass } from "@/components/ui/primitives";
import { examples } from "@/lib/example-questions";
import { setDraft } from "@/lib/features/composer/composerSlice";
import { cn } from "@/lib/utils";
import { useAppDispatch } from "@/lib/hooks";
import { useGetConfigQuery } from "@/lib/services/codesageApi";

const notices: Partial<Record<ConnectionState, string>> = {
  disabled: "This demo is switched off at the moment.",
  unavailable:
    "The server is starting. On the free plan it sleeps when nobody visits and needs about a minute. This page tries again by itself.",
  "not-configured": "The website is not connected to its server yet.",
  degraded: "Some data could not be loaded. Try again in a moment.",
};

const TILE =
  "flex h-full items-center gap-3.5 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 text-left shadow-[var(--shadow)] sm:p-5";

function Example({ question, hint, icon }: (typeof examples)[number]) {
  return (
    <>
      <IconTile icon={icon} />
      <span className="min-w-0">
        <span className="block font-semibold leading-snug text-[var(--foreground)]">{question}</span>
        <span className="mt-0.5 block text-sm leading-snug text-[var(--muted)]">{hint}</span>
      </span>
    </>
  );
}

export function DashboardOverview({
  repositories,
  metrics,
  loading,
  refreshing,
  connection,
  off,
  selected,
  onSelect,
  onRefresh,
  onOpenNavigation,
}: {
  repositories: DashboardResource<Repository[]> | null;
  metrics: DashboardResource<LatencyMetric[]> | null;
  loading: boolean;
  refreshing: boolean;
  connection: ConnectionState;
  /** Nobody can use the app now, so show one notice and nothing that needs the server. */
  off: boolean;
  selected: string | null;
  onSelect: (name: string) => void;
  onRefresh: () => void;
  onOpenNavigation: () => void;
}) {
  const dispatch = useAppDispatch();
  const { data: config } = useGetConfigQuery();
  const notice = notices[connection];
  const empty = repositories?.status === "success" && repositories.data.length === 0;

  return (
    <main className="min-w-0" aria-busy={loading}>
      <div className="mx-auto w-full max-w-[1180px] px-4 pb-10 pt-4 sm:px-8 xl:pt-10">
        <Button onClick={onOpenNavigation} className="mb-6 xl:hidden">
          <Menu aria-hidden="true" size={16} />
          Menu
        </Button>

        <header className="flex flex-col gap-6 border-b border-[var(--border-strong)] pb-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <h1 className="atlas-display text-[2.125rem] leading-[1.1] text-[var(--foreground)] sm:text-[2.5rem]">
              Ask questions about any code project
            </h1>
            <p className="mt-3 max-w-[75ch] text-pretty text-base leading-relaxed text-[var(--muted-strong)]">
              CodeSage searches the code, finds the right place and answers with the file and the lines.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            <Button onClick={onRefresh} disabled={refreshing} className="h-11">
              <RefreshCw
                aria-hidden="true"
                size={16}
                className={refreshing ? "animate-spin motion-reduce:animate-none" : ""}
              />
              Refresh
            </Button>
            {off ? (
              <Button variant="primary" disabled className="h-11 px-5">
                <MessageSquare aria-hidden="true" size={16} />
                Open chat
              </Button>
            ) : empty ? (
              config?.ingestion && (
                <a href="#add-project" className={buttonClass("primary", "h-11 px-5")}>
                  Add the first project
                </a>
              )
            ) : (
              <Link href="/chat" className={buttonClass("primary", "h-11 px-5")}>
                <MessageSquare aria-hidden="true" size={16} />
                Open chat
              </Link>
            )}
          </div>
        </header>

        {notice && (
          <p
            role="alert"
            className="mt-6 rounded-[var(--radius-md)] border border-[var(--warning-line)] bg-[var(--warning-soft)] px-4 py-3 text-sm leading-relaxed text-[var(--foreground)]"
          >
            {notice}
          </p>
        )}

        {(off || !empty) && (
          <ul aria-label="Example questions" className="mt-6 grid gap-4 md:grid-cols-3">
            {examples.map(({ question, hint, icon }) => (
              <li key={question}>
                {off ? (
                  <button type="button" disabled aria-label={question} className={cn(TILE, "w-full cursor-not-allowed opacity-60")}>
                    <Example question={question} hint={hint} icon={icon} />
                  </button>
                ) : (
                  <Link
                    href="/chat"
                    aria-label={question}
                    onClick={() => dispatch(setDraft(question))}
                    className={cn(TILE, "transition-colors hover:border-[var(--primary)]")}
                  >
                    <Example question={question} hint={hint} icon={icon} />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}

        {!off && (
          <>
            <div className={empty ? "mt-6" : "mt-4"}>
              <RepositoryOnboarding onComplete={onRefresh} />
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <RepositorySection result={repositories} loading={loading} selected={selected} onSelect={onSelect} />
              <MetricsSection result={metrics} loading={loading} />
            </div>
          </>
        )}

        <footer className="mt-8 text-sm text-[var(--muted)]">
          A demo on free plans. All visitors share the same projects and daily limits.
        </footer>
      </div>
    </main>
  );
}
