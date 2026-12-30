"use client";

import Link from "next/link";
import { Menu } from "lucide-react";
import { AnswerSpecimen } from "./answer-specimen";
import { MetricsSection } from "./metrics-section";
import { RepositoryOnboarding } from "./repository-onboarding";
import { RepositorySection } from "./repository-section";
import type { ConnectionState, DashboardResource, LatencyMetric, Repository } from "./dashboard-types";
import { Button, buttonClass } from "@/components/ui/primitives";
import { exampleQuestions } from "@/lib/example-questions";
import { setDraft } from "@/lib/features/composer/composerSlice";
import { useAppDispatch } from "@/lib/hooks";
import { useGetConfigQuery } from "@/lib/services/codesageApi";

const notices: Partial<Record<ConnectionState, string>> = {
  disabled: "This demo is switched off at the moment.",
  unavailable:
    "The server is starting. On the free plan it sleeps when nobody visits and needs about a minute. This page tries again by itself.",
  "not-configured": "The website is not connected to its server yet.",
  degraded: "Some data could not be loaded. Try again in a moment.",
};

export function DashboardOverview({
  repositories,
  metrics,
  loading,
  refreshing,
  connection,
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
      <div className="mx-auto w-full max-w-[1120px] px-4 pb-12 pt-4 sm:px-8 xl:pt-14">
        <Button onClick={onOpenNavigation} className="mb-6 xl:hidden">
          <Menu aria-hidden="true" size={15} />
          Menu
        </Button>

        {notice && (
          <p
            role="alert"
            className="mb-8 rounded-[var(--radius-md)] border border-[var(--warning-line)] bg-[var(--warning-soft)] px-4 py-3 text-sm leading-relaxed text-[var(--foreground)]"
          >
            {notice}
          </p>
        )}

        <div className="grid items-start gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.02fr)]">
          <div className="min-w-0">
            <h1 className="atlas-display text-[2.25rem] font-semibold leading-[1.08] text-[var(--foreground)] sm:text-[2.9rem]">
              Ask questions about any code project
            </h1>
            <p className="mt-4 max-w-[46ch] text-[1.0625rem] leading-relaxed text-[var(--muted-strong)]">
              CodeSage searches the code, finds the right place and answers with the file and the lines. If the code has no answer, it should say so.
            </p>

            {empty ? (
              config?.ingestion && (
                <a href="#add-project" className={buttonClass("primary", "mt-7 h-12 px-6 text-base")}>
                  Add the first project
                </a>
              )
            ) : (
              <>
                <Link href="/chat" className={buttonClass("primary", "mt-7 h-12 px-6 text-base")}>
                  Open chat
                </Link>
                <p id="examples" className="mt-8 text-sm text-[var(--muted)]">Or start with an example</p>
                <ul aria-label="Example questions" className="mt-1">
                  {exampleQuestions.map((question) => (
                    <li key={question} className="border-b border-[var(--border-strong)] last:border-0">
                      <Link
                        href="/chat"
                        onClick={() => dispatch(setDraft(question))}
                        className="flex min-h-11 items-center text-[0.9375rem] font-medium text-[var(--primary)] underline-offset-4 hover:text-[var(--primary-strong)] hover:underline"
                      >
                        {question}
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <AnswerSpecimen />
        </div>

        <div className="mt-14 grid items-start gap-5 lg:grid-cols-2">
          <RepositorySection
            result={repositories}
            loading={loading}
            refreshing={refreshing}
            selected={selected}
            onSelect={onSelect}
            onRefresh={onRefresh}
          />
          <RepositoryOnboarding onComplete={onRefresh} />
        </div>

        <div className="mt-14">
          <MetricsSection result={metrics} loading={loading} />
        </div>

        <footer className="mt-14 border-t border-[var(--border-strong)] pt-4 text-sm text-[var(--muted)]">
          A demo on free plans. All visitors share the same projects and daily limits.
        </footer>
      </div>
    </main>
  );
}
