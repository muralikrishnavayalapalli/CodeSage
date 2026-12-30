"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent, ReactNode, ReactElement } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { ArrowUp, Check, Copy, FileCode2, LoaderCircle, Menu, PanelRight, X } from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/lib/hooks";
import type { AnsweredQuestion } from "@/components/chat/sources-panel";
import { findReferences } from "@/lib/source-references";
import { ProjectSelect } from "@/components/chat/project-select";
import { selectRepository } from "@/lib/features/repository/repositorySlice";
import { selectActiveRepository, selectRepositories } from "@/lib/features/repository/repositorySelectors";
import { useChatMutation, useGetRepositoriesQuery, type ChatResponse, type ChatSource } from "@/lib/services/codesageApi";
import { Button, IconTile, buttonClass } from "@/components/ui/primitives";
import { examples } from "@/lib/example-questions";
import { cn } from "@/lib/utils";
import { errorMessage, isSwitchedOff, isTemporary } from "@/lib/messages";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  source?: ChatResponse["source"];
};

const MAX_QUESTION_CHARS = 6_000; // same limit as on the server
const MAX_HISTORY_CHARS = 4_000; // the server refuses a longer history and models get slow
const SLOW_AFTER_MS = 12_000;

const sourceLabels: Record<ChatSource, string> = {
  kb: "From the code",
  web: "From the web",
  direct: "General knowledge",
  fallback: "Not found in the code",
};

function CopyButton({
  text,
  label,
  className,
  children,
}: {
  text: string;
  label: string;
  className: string;
  children?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2_000);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(
          () => setCopied(true),
          () => undefined,
        );
      }}
      aria-label={copied ? "Copied" : label}
      className={className}
    >
      {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
      {children && (copied ? "Copied" : children)}
    </button>
  );
}

function extractCodeText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }

  if (Array.isArray(node)) {
    return node.map(extractCodeText).join("");
  }

  if (node && typeof node === "object" && "props" in node) {
    return extractCodeText((node as React.ReactElement<{ children?: React.ReactNode }>).props.children);
  }

  return "";
}

function AssistantAnswer({ content }: { content: string }) {
  return (
    <div className="chat-markdown min-w-0">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{
          pre({ children }) {
            const codeElement = Array.isArray(children)
              ? children.find((child) => child && typeof child === "object" && "props" in child)
              : children;

            const codeProps =
              codeElement && typeof codeElement === "object" && "props" in codeElement
                ? (
                    codeElement as ReactElement<{
                      className?: string;
                      children?: ReactNode;
                    }>
                  ).props
                : undefined;

            const language = /language-([\w+-]+)/.exec(codeProps?.className ?? "")?.[1] ?? "code";

            const codeText = extractCodeText(codeProps?.children ?? children).replace(/\n$/, "");

            return (
              <div className="my-4 overflow-hidden rounded-[var(--radius-md)] border border-[var(--code-line)] bg-[var(--code)] text-[var(--code-text)]">
                <div className="flex items-center justify-between border-b border-[var(--code-line)] py-1 pl-4 pr-1.5">
                  <span className="atlas-mono text-xs text-[var(--code-muted)]">{language}</span>

                  <CopyButton
                    text={codeText}
                    label="Copy code"
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-[var(--radius-sm)] px-2 text-xs text-[var(--code-text)] outline-offset-[-2px] hover:underline focus-visible:outline-[var(--code-title)]"
                  >
                    Copy
                  </CopyButton>
                </div>

                <pre className="m-0 overflow-x-auto p-4">{children}</pre>
              </div>
            );
          },

          code({ className, children, ...props }) {
            return (
              <code className={className} {...props}>
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

/** Question, answer and message box share one column, narrow enough to read well. */
const COLUMN = "mx-auto w-full max-w-[808px] px-4 sm:px-6";

function AnswerFooter({ message, open, onClick }: { message: ChatMessage; open: boolean; onClick: () => void }) {
  const count = findReferences(message.content).length;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-[var(--muted)]">
      {count > 0 && (
        <button
          type="button"
          aria-expanded={open}
          onClick={onClick}
          className={cn(
            "inline-flex min-h-9 items-center gap-2 rounded-[var(--radius-md)] border px-3 font-medium transition-colors",
            open
              ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-strong)]"
              : "border-[var(--border-strong)] text-[var(--foreground)] hover:border-[var(--primary)]",
          )}
        >
          <FileCode2 size={15} aria-hidden="true" />
          {count === 1 ? "1 source" : `${count} sources`}
        </button>
      )}
      {message.source && <span>{sourceLabels[message.source]}</span>}
      <CopyButton
        text={message.content}
        label="Copy answer"
        className="inline-flex size-9 items-center justify-center rounded-[var(--radius-md)] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
      />
    </div>
  );
}

export function ChatWorkspace({
  shownAnswer,
  sourcesOpen,
  onAnswer,
  onShowSources,
  onToggleSources,
  onOpenNavigation,
}: {
  /** The answer whose sources are open at the moment. */
  shownAnswer: string | null;
  sourcesOpen: boolean;
  onAnswer: (answered: AnsweredQuestion | null) => void;
  onShowSources: (answered: AnsweredQuestion) => void;
  onToggleSources: () => void;
  onOpenNavigation: () => void;
}) {
  const dispatch = useAppDispatch();
  const repositories = useAppSelector(selectRepositories);
  const activeRepository = useAppSelector(selectActiveRepository);
  const repositoriesQuery = useGetRepositoriesQuery();
  const [chat] = useChatMutation();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const loading = pending !== null;
  const [error, setError] = useState<{ text: string; temporary: boolean } | null>(null);
  const conversationRef = useRef<HTMLDivElement>(null);
  const lastQuestionRef = useRef<HTMLElement>(null);
  const previousRepositoryRef = useRef<string | null>(null);
  const requestRef = useRef<ReturnType<typeof chat> | null>(null);

  // Forget the running request. Its answer must not reach another conversation.
  const cancelRequest = useCallback(() => {
    requestRef.current?.abort();
    requestRef.current = null;
    setPending(null);
  }, []);

  useEffect(() => () => requestRef.current?.abort(), []);

  useEffect(() => {
    const currentRepository = activeRepository?.repo_name ?? null;
    const previousRepository = previousRepositoryRef.current;
    if (previousRepository && previousRepository !== currentRepository) {
      cancelRequest();
      setMessages([]);
      setInput("");
      setError(null);
      onAnswer(null);
    }
    previousRepositoryRef.current = currentRepository;
  }, [activeRepository?.repo_name, cancelRequest, onAnswer]);

  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [loading]);

  useEffect(() => {
    const conversation = conversationRef.current;
    const question = lastQuestionRef.current;
    if (conversation && question) {
      // Show the start of the answer. The end of a long answer is the wrong place to begin.
      conversation.scrollTop = question.offsetTop - 16;
    }
  }, [messages, loading]);

  const handleSubmit = useCallback(async () => {
    const question = input.trim();
    if (loading || !question || !activeRepository) return;

    setPending(question);
    setInput("");
    setError(null);
    const history = messages.slice(-8).map((message) => ({
      role: message.role,
      content: message.content.slice(0, MAX_HISTORY_CHARS),
    }));
    const request = chat({ question, repo_name: activeRepository.repo_name, history });
    requestRef.current = request;

    try {
      const response = await request.unwrap();
      if (requestRef.current !== request) return;

      setMessages((current) => [
        ...current,
        { role: "user", content: question },
        {
          role: "assistant",
          content: response.answer,
          source: response.source,
        },
      ]);
      onAnswer({ question, answer: response.answer, source: response.source });
    } catch (requestError) {
      if (requestRef.current !== request) return;
      setError({ text: errorMessage(requestError), temporary: isTemporary(requestError) });
      setInput(question);
    }
    requestRef.current = null;
    setPending(null);
  }, [activeRepository, chat, input, loading, messages, onAnswer]);

  function submitForm(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void handleSubmit();
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    // While a word is being composed (Telugu, Hindi, Japanese), Enter only accepts the word.
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;

    if (!event.shiftKey) {
      event.preventDefault();
      void handleSubmit();
      return;
    }

    event.preventDefault();
    const textarea = event.currentTarget;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const nextValue = input.slice(0, start) + "\n" + input.slice(end);
    setInput(nextValue);
    requestAnimationFrame(() => textarea.setSelectionRange(start + 1, start + 1));
  }

  function stop(): void {
    const question = pending;
    cancelRequest();
    if (question) setInput(question);
  }

  const shown: ChatMessage[] = pending ? [...messages, { role: "user", content: pending }] : messages;
  const lastQuestion = shown.findLastIndex((message) => message.role === "user");
  const off = isSwitchedOff(repositoriesQuery.error);
  const canSubmit = Boolean(activeRepository && !off && input.trim() && !loading);
  const repositoryLoading = repositoriesQuery.isLoading;
  const loadError = off || repositories.length === 0 ? repositoriesQuery.error : undefined;

  return (
    <main className="min-w-0">
      <div className="flex h-dvh min-w-0 flex-col">
        <h1 className="sr-only">Chat</h1>
        <header className="relative flex items-center gap-2 border-b border-[var(--border)] px-4 py-3 sm:px-6">
          <Button onClick={onOpenNavigation} aria-label="Open menu" className="size-11 shrink-0 px-0 xl:hidden">
            <Menu size={18} aria-hidden="true" />
          </Button>
          <div className="flex min-w-0 flex-1 sm:max-w-[400px]">
            <ProjectSelect
              projects={repositories.map(({ repo_name: name }) => name)}
              selected={activeRepository?.repo_name ?? null}
              onSelect={(name) => dispatch(selectRepository(name))}
              disabled={off || repositoryLoading || repositories.length === 0}
              placeholder={repositoryLoading ? "Loading" : repositories.length === 0 ? "No project" : "Choose a project"}
            />
          </div>
          <Button
            onClick={onToggleSources}
            aria-label={sourcesOpen ? "Hide sources" : "Show sources"}
            aria-expanded={sourcesOpen}
            className="ml-auto h-11 shrink-0 px-3 sm:px-4"
          >
            <PanelRight size={18} aria-hidden="true" />
            <span className="hidden sm:inline">Sources</span>
          </Button>
        </header>

        <div
          ref={conversationRef}
          role="log"
          aria-label="Conversation"
          aria-live="polite"
          className="thin-scroll relative min-h-0 flex-1 overflow-y-auto scroll-smooth motion-reduce:scroll-auto"
        >
          <div className={cn(COLUMN, "min-h-full py-8 sm:py-10", shown.length === 0 && "flex flex-col justify-center")}>
            {shown.length === 0 ? (
              <>
                {activeRepository && !off ? (
                  <>
                    <h2 className="atlas-display text-[1.875rem] leading-tight sm:text-[2.25rem] text-[var(--foreground)]">
                      What would you like to understand?
                    </h2>
                    <ul aria-label="Example questions" className="mt-7 border-t border-[var(--border)]">
                      {examples.map(({ question, hint, icon }) => (
                        <li key={question} className="border-b border-[var(--border)]">
                          <button
                            type="button"
                            aria-label={question}
                            onClick={() => {
                              setInput(question);
                              document.getElementById("question-input")?.focus();
                            }}
                            className="group flex min-h-16 w-full items-center gap-4 rounded-[var(--radius-sm)] py-3 text-left outline-offset-[-2px]"
                          >
                            <IconTile icon={icon} />
                            <span>
                              <span className="block font-semibold leading-snug text-[var(--foreground)] group-hover:text-[var(--primary-strong)]">
                                {question}
                              </span>
                              <span className="mt-0.5 block text-sm leading-snug text-[var(--muted)]">{hint}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <>
                    <h2 className="atlas-display text-[1.875rem] leading-tight sm:text-[2.25rem] text-[var(--foreground)]">
                      {repositoryLoading
                        ? "Loading the projects"
                        : off
                          ? "CodeSage can't answer right now"
                          : loadError
                            ? "The projects could not be loaded"
                            : repositories.length > 0
                              ? "Choose a project first"
                              : "No project is ready yet"}
                    </h2>
                    <p className="mt-2 max-w-[56ch] text-[0.9375rem] leading-relaxed text-[var(--muted-strong)]">
                      {repositoryLoading
                        ? "After a quiet time, the free server needs about a minute to start."
                        : loadError
                          ? errorMessage(loadError)
                          : repositories.length > 0
                            ? "Your questions are always about one project."
                            : "You can ask questions as soon as the code of a project has been read."}
                    </p>
                    {!repositoryLoading && !loadError && repositories.length === 0 && (
                      <Link href="/dashboard" className={buttonClass("quiet", "mt-5 h-11 w-fit")}>
                        Go to the dashboard
                      </Link>
                    )}
                  </>
                )}
              </>
            ) : (
              <div className="grid gap-9">
                {shown.map((message, index) =>
                  message.role === "user" ? (
                    <article key={index} ref={index === lastQuestion ? lastQuestionRef : undefined} aria-label="Your question">
                      <p className="ml-auto w-fit max-w-[min(92%,56ch)] whitespace-pre-wrap break-words rounded-[1.125rem] bg-[var(--primary-soft)] px-5 py-3 text-base leading-relaxed text-[var(--foreground)]">
                        {message.content}
                      </p>
                    </article>
                  ) : (
                    <article key={index} aria-label="Answer" className="min-w-0">
                      <AssistantAnswer content={message.content} />
                      <AnswerFooter
                        message={message}
                        open={shownAnswer === message.content}
                        onClick={() => {
                          if (shownAnswer === message.content) onToggleSources();
                          else {
                            onShowSources({
                              question: shown[index - 1]?.content ?? "",
                              answer: message.content,
                              source: message.source ?? "direct",
                            });
                          }
                        }}
                      />
                    </article>
                  ),
                )}

                {loading && (
                  <div className="text-sm text-[var(--muted-strong)]">
                    <p className="flex items-center gap-2.5">
                      <LoaderCircle
                        size={15}
                        className="animate-spin text-[var(--primary)] motion-reduce:animate-none"
                        aria-hidden="true"
                      />
                      Reading the code
                      <button
                        type="button"
                        onClick={stop}
                        className="min-h-9 px-1 font-medium text-[var(--foreground)] underline underline-offset-4"
                      >
                        Stop
                      </button>
                    </p>
                    {slow && (
                      <p className="mt-1">
                        This takes longer than usual. The free server may be starting, that can take about a minute.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className={cn(COLUMN, "shrink-0 pb-4 pt-2")}>
          {off && !error && shown.length > 0 && (
            <p
              role="alert"
              className="mb-3 rounded-[var(--radius-md)] border border-[var(--warning-line)] bg-[var(--warning-soft)] px-4 py-3 text-sm leading-relaxed text-[var(--foreground)]"
            >
              {errorMessage(loadError)}
            </p>
          )}
          {error && (
            <div
              role="alert"
              className={cn(
                "mb-3 flex items-start gap-2 rounded-[var(--radius-md)] border px-4 py-3 text-sm leading-relaxed text-[var(--foreground)]",
                error.temporary
                  ? "border-[var(--warning-line)] bg-[var(--warning-soft)]"
                  : "border-[var(--destructive-line)] bg-[var(--destructive-soft)]",
              )}
            >
              <span className="min-w-0 flex-1">{error.text}</span>
              <button type="button" onClick={() => setError(null)} aria-label="Dismiss message" className="-m-2 shrink-0 p-2.5">
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          )}

          <form
            onSubmit={submitForm}
            className="flex items-end gap-2 rounded-[1.125rem] border border-[var(--control)] bg-[var(--surface)] p-2 shadow-[var(--shadow)] focus-within:border-[var(--focus)] focus-within:ring-1 focus-within:ring-[var(--focus)]"
          >
            <textarea
              id="question-input"
              placeholder="Ask a question about this project"
              aria-label="Question"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleComposerKeyDown}
              disabled={!activeRepository || off || loading}
              maxLength={MAX_QUESTION_CHARS}
              rows={1}
              className="thin-scroll max-h-48 min-h-11 w-full min-w-0 resize-none border-0 bg-transparent px-3 py-2.5 text-base leading-6 text-[var(--foreground)] outline-none [field-sizing:content] placeholder:text-[var(--muted)] disabled:cursor-not-allowed"
            />
            <Button
              type="submit"
              variant="primary"
              aria-label="Submit question"
              disabled={!canSubmit}
              className="size-11 shrink-0 rounded-[0.75rem] px-0"
            >
              <ArrowUp size={19} aria-hidden="true" />
            </Button>
          </form>
          <p className="mt-2.5 text-center text-xs text-[var(--muted)]">Answers can be wrong. Check them in the code.</p>
        </div>
      </div>
    </main>
  );
}
