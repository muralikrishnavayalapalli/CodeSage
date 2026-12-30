"use client";

import { useCallback, useState } from "react";
import { SourcesPanel, type AnsweredQuestion } from "@/components/chat/sources-panel";
import { ApplicationShell } from "@/components/shell/application-shell";
import { useAppState } from "@/lib/use-app-state";
import { ChatWorkspace } from "./chat-workspace";

export default function ChatPage() {
  const { connection } = useAppState();
  const [shown, setShown] = useState<AnsweredQuestion | null>(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);

  // A new answer replaces the shown one. A new conversation starts without any.
  const handleAnswer = useCallback((answered: AnsweredQuestion | null) => {
    setShown(answered);
    if (!answered) setSourcesOpen(false);
  }, []);
  const closeSources = useCallback(() => setSourcesOpen(false), []);

  return (
    <ApplicationShell
      activeSection="chat"
      connection={connection}
      sidePanel={{
        label: "Sources",
        open: sourcesOpen,
        onClose: closeSources,
        content: <SourcesPanel shown={shown} open={sourcesOpen} />,
      }}
    >
      {({ onOpenNavigation }) => (
        <ChatWorkspace
          shownAnswer={sourcesOpen ? (shown?.answer ?? null) : null}
          sourcesOpen={sourcesOpen}
          onAnswer={handleAnswer}
          onShowSources={(answered) => {
            setShown(answered);
            setSourcesOpen(true);
          }}
          onToggleSources={() => setSourcesOpen((open) => !open)}
          onOpenNavigation={onOpenNavigation}
        />
      )}
    </ApplicationShell>
  );
}
