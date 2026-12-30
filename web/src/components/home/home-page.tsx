"use client";

import Link from "next/link";
import { Code2, MessageSquare } from "lucide-react";
import { ThemeControl } from "@/components/shell/theme-control";
import { Button, buttonClass } from "@/components/ui/primitives";
import { useGetConfigQuery } from "@/lib/services/codesageApi";
import { connectionNotices, useAppState } from "@/lib/use-app-state";
import { AnswerExample } from "./answer-example";

export function HomePage() {
  const { connection, off, projects } = useAppState();
  const { data: config } = useGetConfigQuery();
  const empty = !off && projects?.status === "success" && projects.data.length === 0;
  const canAdd = config?.ingestion === true;
  const notice =
    connectionNotices[connection] ??
    (empty && config && !canAdd ? "No project is ready yet. Please come back later." : undefined);

  return (
    <div className="min-h-dvh bg-[var(--background)] text-[var(--foreground)]">
      <header className="mx-auto flex h-18 w-full max-w-[1080px] items-center justify-between px-4 sm:px-8">
        <span className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-solid)] text-[var(--on-accent)]">
            <Code2 aria-hidden="true" size={17} strokeWidth={2} />
          </span>
          <span className="atlas-display text-lg">CodeSage</span>
        </span>
        <ThemeControl />
      </header>

      <main className="mx-auto w-full max-w-[1080px] px-4 pb-16 pt-10 sm:px-8 sm:pt-16">
        <h1 className="atlas-display max-w-[14ch] text-[2.75rem] leading-[1.05] sm:text-[4rem]">
          Ask questions about any code project
        </h1>
        <p className="mt-5 max-w-[52ch] text-pretty text-lg leading-relaxed text-[var(--muted-strong)]">
          CodeSage searches the code, finds the right place and answers with the file and the lines.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          {empty && canAdd ? (
            <Link href="/dashboard" className={buttonClass("primary", "h-13 px-7 text-base")}>
              Add the first project
            </Link>
          ) : off || empty ? (
            <Button variant="primary" disabled className="h-13 px-7 text-base">
              <MessageSquare aria-hidden="true" size={18} />
              Open chat
            </Button>
          ) : (
            <Link href="/chat" className={buttonClass("primary", "h-13 px-7 text-base")}>
              <MessageSquare aria-hidden="true" size={18} />
              Open chat
            </Link>
          )}
          <Link href="/dashboard" className={buttonClass("quiet", "h-13 px-6 text-base")}>
            View dashboard
          </Link>
        </div>

        {notice && (
          <p
            role="alert"
            className="mt-6 max-w-[62ch] rounded-[var(--radius-md)] border border-[var(--warning-line)] bg-[var(--warning-soft)] px-4 py-3 text-sm leading-relaxed"
          >
            {notice}
          </p>
        )}

        <div className="mt-14 sm:mt-20">
          <AnswerExample />
        </div>
      </main>
    </div>
  );
}
