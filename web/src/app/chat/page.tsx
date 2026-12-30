"use client";

import { useCallback, useState } from "react";
import { ApplicationShell } from "@/components/shell/application-shell";
import { useAppState } from "@/lib/use-app-state";
import { findReferences } from "@/lib/source-references";
import type { ChatSource } from "@/lib/services/codesageApi";
import { ChatWorkspace } from "./chat-workspace";

type LatestAnswer = { answer: string; source: ChatSource };

const origins: Record<ChatSource, string> = {
  kb: "The last answer was written from the code of this project.",
  web: "The last answer was written from web pages, not from this project.",
  direct: "The last answer is general knowledge. The code was not searched.",
  fallback: "The search found no code that answers the last question.",
};

function Sources({ latest }: { latest: LatestAnswer | null }) {
  const references = latest ? findReferences(latest.answer) : [];

  return (
    <>
      <h2 className="atlas-display text-lg text-[var(--foreground)]">Sources</h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--muted-strong)]">
        {latest ? origins[latest.source] : "The files and lines of an answer appear here, so you can check it."}
      </p>
      {references.length > 0 ? (
        <ul aria-label="Files in the last answer" className="mt-5 grid gap-2.5">
          {references.map((reference) => {
            const [path, lines] = reference.split(/:(?=\d)/);
            const cut = path.lastIndexOf("/") + 1;
            return (
              <li key={reference} title={reference} className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-raised)] px-3.5 py-3">
                <p className="atlas-mono break-words text-[13px] font-medium leading-5 text-[var(--foreground)]">{path.slice(cut)}</p>
                <p className="mt-0.5 break-words text-[13px] leading-5 text-[var(--muted)]">
                  {cut > 0 && `${path.slice(0, cut - 1)}, `}
                  {lines.includes("-") ? "lines" : "line"} {lines.replace("-", " to ")}
                </p>
              </li>
            );
          })}
        </ul>
      ) : (
        latest && <p className="mt-4 text-sm leading-relaxed text-[var(--muted)]">It names no file with line numbers.</p>
      )}
    </>
  );
}

export default function ChatPage() {
  const [latest, setLatest] = useState<LatestAnswer | null>(null);
  const handleAssistantAnswer = useCallback((answer: string | null, source: ChatSource | null) => {
    setLatest(answer && source ? { answer, source } : null);
  }, []);

  const { connection } = useAppState();

  return (
    <ApplicationShell activeSection="chat" connection={connection} inspectorContent={<Sources latest={latest} />}>
      {({ onOpenNavigation, onOpenInspector }) => (
        <ChatWorkspace
          onAssistantAnswer={handleAssistantAnswer}
          onOpenNavigation={onOpenNavigation}
          onOpenInspector={onOpenInspector}
        />
      )}
    </ApplicationShell>
  );
}
