"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import { Menu, Plus, RefreshCw, X } from "lucide-react";
import { ApplicationShell } from "@/components/shell/application-shell";
import { Drawer } from "@/components/shell/drawer";
import { Button, IconButton } from "@/components/ui/primitives";
import { selectRepository } from "@/lib/features/repository/repositorySlice";
import { useAppDispatch } from "@/lib/hooks";
import { useSavedJob } from "@/lib/saved-job";
import { useGetConfigQuery } from "@/lib/services/codesageApi";
import { connectionNotices, useAppState } from "@/lib/use-app-state";
import { useHash } from "@/lib/use-hash";
import { cn } from "@/lib/utils";
import { AddProjectForm } from "./add-project-form";
import { AppParts } from "./app-parts";
import { JobQueue } from "./job-queue";
import { MetricsSection } from "./metrics-section";
import { ProjectList } from "./project-list";

const TABS = ["projects", "queue", "system"] as const;
type Tab = (typeof TABS)[number];
const names: Record<Tab, string> = { projects: "Projects", queue: "Queue", system: "System" };

function openTab(tab: Tab): void {
  window.location.hash = tab;
}

export function DashboardView() {
  const app = useAppState({ withTimes: true });
  const dispatch = useAppDispatch();
  const { data: config } = useGetConfigQuery();
  const job = useSavedJob();
  const hash = useHash();
  const active = TABS.find((tab) => tab === hash) ?? "projects";
  const [adding, setAdding] = useState(false);
  const notice = connectionNotices[app.connection];

  function handleTabKey(event: KeyboardEvent): void {
    const at = TABS.indexOf(active);
    const moves: Record<string, number> = {
      ArrowRight: (at + 1) % TABS.length,
      ArrowLeft: (at + TABS.length - 1) % TABS.length,
      Home: 0,
      End: TABS.length - 1,
    };
    if (!(event.key in moves)) return;
    event.preventDefault();
    const next = TABS[moves[event.key]];
    openTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  }

  // Every tab stays on the page, only hidden. So a job is also followed while another tab is open.
  const panel = (tab: Tab, content: ReactNode) => (
    <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} hidden={active !== tab} className="pt-8">
      {content}
    </div>
  );

  return (
    <ApplicationShell activeSection="dashboard" connection={app.connection}>
      {({ onOpenNavigation }) => (
        <main className="min-w-0" aria-busy={app.refreshing}>
          <div className="mx-auto w-full max-w-[960px] px-4 pb-16 pt-4 sm:px-8 xl:pt-10">
            <Button onClick={onOpenNavigation} className="mb-6 h-11 xl:hidden">
              <Menu aria-hidden="true" size={16} />
              Menu
            </Button>

            <header className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="atlas-display text-[2rem] leading-tight text-[var(--foreground)]">Dashboard</h1>
                <p className="mt-1.5 text-[var(--muted-strong)]">Projects, queue and health of CodeSage</p>
              </div>
              <Button onClick={app.refresh} disabled={app.refreshing} className="h-11">
                <RefreshCw
                  aria-hidden="true"
                  size={16}
                  className={app.refreshing ? "animate-spin motion-reduce:animate-none" : ""}
                />
                Refresh
              </Button>
            </header>

            {notice && (
              <p
                role="alert"
                className="mt-6 rounded-[var(--radius-md)] border border-[var(--warning-line)] bg-[var(--warning-soft)] px-4 py-3 text-sm leading-relaxed text-[var(--foreground)]"
              >
                {notice}
              </p>
            )}

            {!app.off && (
              <>
                <div
                  role="tablist"
                  aria-label="Dashboard"
                  onKeyDown={handleTabKey}
                  className="mt-8 flex gap-1 border-b border-[var(--border-strong)]"
                >
                  {TABS.map((tab) => (
                    <button
                      key={tab}
                      id={`tab-${tab}`}
                      type="button"
                      role="tab"
                      aria-selected={tab === active}
                      aria-controls={`panel-${tab}`}
                      tabIndex={tab === active ? 0 : -1}
                      onClick={() => openTab(tab)}
                      className={cn(
                        "-mb-px flex min-h-12 items-center gap-2 border-b-2 px-4 text-[0.9375rem] outline-offset-[-3px] transition-colors",
                        tab === active
                          ? "border-[var(--primary)] font-semibold text-[var(--primary-strong)]"
                          : "border-transparent font-medium text-[var(--muted-strong)] hover:text-[var(--foreground)]",
                      )}
                    >
                      {names[tab]}
                      {tab === "queue" && job && (
                        <span className="rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-xs font-semibold tabular-nums text-[var(--primary-strong)]">
                          1
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                {panel(
                  "projects",
                  <section aria-labelledby="projects-heading">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h2 id="projects-heading" className="atlas-display text-xl text-[var(--foreground)]">
                          Ready for questions
                        </h2>
                        {config?.ingestion === false && (
                          <p className="mt-1 text-sm text-[var(--muted)]">Adding projects is switched off in this demo.</p>
                        )}
                      </div>
                      {config?.ingestion && (
                        <Button variant="primary" onClick={() => setAdding(true)} className="h-11 px-5">
                          <Plus aria-hidden="true" size={17} />
                          Add project
                        </Button>
                      )}
                    </div>
                    <div className="mt-5">
                      <ProjectList result={app.projects} onSelect={(name) => dispatch(selectRepository(name))} />
                    </div>
                  </section>,
                )}
                {panel("queue", <JobQueue onComplete={app.refresh} />)}
                {panel(
                  "system",
                  <div className="grid gap-12">
                    <AppParts parts={app.parts} />
                    <MetricsSection result={app.times} />
                  </div>,
                )}
              </>
            )}
          </div>

          {adding && (
            <Drawer label="Add a project" side="center" onClose={() => setAdding(false)}>
              <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-pop)] sm:p-8">
                <div className="mb-6 flex items-start justify-between gap-4">
                  <div>
                    <h2 className="atlas-display text-xl text-[var(--foreground)]">Add a project</h2>
                    <p className="mt-1 text-sm text-[var(--muted)]">CodeSage reads the code once, then you can ask.</p>
                  </div>
                  <IconButton onClick={() => setAdding(false)} aria-label="Close" className="-mr-2 -mt-2">
                    <X aria-hidden="true" size={18} />
                  </IconButton>
                </div>
                <AddProjectForm
                  onAdded={() => {
                    setAdding(false);
                    openTab("queue");
                  }}
                />
              </div>
            </Drawer>
          )}
        </main>
      )}
    </ApplicationShell>
  );
}
