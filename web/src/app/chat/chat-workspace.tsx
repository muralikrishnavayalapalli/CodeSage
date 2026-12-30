"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent, ReactNode, ReactElement } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import {
  ArrowUp,
  Bot,
  Check,
  Copy,
  LoaderCircle,
  Menu,
  MessageSquare,
  PanelRight,
  Sparkles,
  UserRound,
} from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/lib/hooks";
import { clearRepository, selectRepository } from "@/lib/features/repository/repositorySlice";
import { selectActiveRepository, selectRepositories } from "@/lib/features/repository/repositorySelectors";
import {
  useChatMutation,
  useGetRepositoriesQuery,
  type ChatResponse,
  type ChatSource,
} from "@/lib/services/codesageApi";
import { Button } from "@/components/ui/primitives";
import { errorMessage } from "@/lib/messages";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  source?: ChatResponse["source"];
};

const suggestedQuestions = [
  "What does this project do?",
  "Where does the program start?",
  "How are errors handled?",
];

const MAX_QUESTION_CHARS = 6_000; // same limit as on the server
const MAX_HISTORY_CHARS = 4_000; // the server refuses a longer history and models get slow
const SLOW_AFTER_MS = 12_000;

const sourceLabels: Record<ChatSource, string> = {
  kb: "Codebase",
  web: "Web",
  direct: "Direct",
  fallback: "Limited context",
};

function CopyButton({ text, label, className, children }: {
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
        void navigator.clipboard?.writeText(text).then(() => setCopied(true), () => undefined);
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

  if (
    node &&
    typeof node === "object" &&
    "props" in node
  ) {
    return extractCodeText(
      (node as React.ReactElement<{ children?: React.ReactNode }>).props.children
    );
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
              ? children.find(
                  (child) =>
                    child &&
                    typeof child === "object" &&
                    "props" in child
                )
              : children;

            const codeProps =
              codeElement &&
              typeof codeElement === "object" &&
              "props" in codeElement
                ? (codeElement as ReactElement<{
                    className?: string;
                    children?: ReactNode;
                  }>).props
                : undefined;

            const language =
              /language-([\w+-]+)/.exec(codeProps?.className ?? "")?.[1] ??
              "code";

            const codeText = extractCodeText(
              codeProps?.children ?? children
            ).replace(/\n$/, "");

            return (
              <div className="my-4 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[#151a17] text-[#e6ece6]">
                <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
                  <span className="atlas-mono text-[10px] uppercase tracking-[0.14em] text-[#a6b7aa]">
                    {language}
                  </span>

                  <CopyButton
                    text={codeText}
                    label="Copy code"
                    className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-[10px] text-[#c9d5cc] transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-soft)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)]"
                  >
                    Copy
                  </CopyButton>
                </div>

                <pre className="m-0 overflow-x-auto p-4">
                  {children}
                </pre>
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

export function ChatWorkspace({
  onAssistantAnswer,
  onOpenNavigation,
  onOpenInspector,
}: {
  onAssistantAnswer: (answer: string | null, source: ChatSource | null) => void;
  onOpenNavigation: () => void;
  onOpenInspector: () => void;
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
  const [error, setError] = useState<string | null>(null);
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
      onAssistantAnswer(null, null);
    }
    previousRepositoryRef.current = currentRepository;
  }, [activeRepository?.repo_name, cancelRequest, onAssistantAnswer]);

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
      onAssistantAnswer(response.answer, response.source);
    } catch (requestError) {
      if (requestRef.current !== request) return;
      setError(errorMessage(requestError));
      setInput(question);
    }
    requestRef.current = null;
    setPending(null);
  }, [activeRepository, chat, input, loading, messages, onAssistantAnswer]);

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
  const canSubmit = Boolean(activeRepository && input.trim() && !loading);
  const repositoryLoading = repositoriesQuery.isLoading;
  const loadError = repositories.length === 0 ? repositoriesQuery.error : undefined;

  return (
    <main className="flex min-h-screen min-w-0 flex-1 flex-col">
      <div className="mx-auto flex h-screen max-h-screen w-full max-w-[1180px] min-w-0 flex-col px-4 py-5 sm:px-6 lg:px-10 lg:py-7">
        <header className="flex flex-col gap-4 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex shrink-0 gap-1 xl:hidden">
              <Button
                onClick={onOpenNavigation}
                aria-label="Open repository navigation"
                className="size-9 px-0"
              >
                <Menu size={15} aria-hidden="true" />
              </Button>
              <Button
                onClick={onOpenInspector}
                aria-label="Open contextual inspector"
                className="size-9 px-0"
              >
                <PanelRight size={15} aria-hidden="true" />
              </Button>
            </div>
            <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--primary)]">
              Code intelligence workspace
            </p>
            <h1 className="atlas-display mt-2 text-2xl font-semibold tracking-tight text-[var(--foreground)] sm:text-3xl">
              Chat with your codebase
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)] sm:text-sm">
              Ask questions. Trace execution. Understand unfamiliar code.
            </p>
            </div>
          </div>

          <div className="w-full sm:max-w-[270px]">
            <label
              htmlFor="repository-select"
              className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.15em] text-[var(--muted)]"
            >
              Repository context
            </label>
            <select
              id="repository-select"
              data-testid="repository-select"
              value={activeRepository?.repo_name ?? ""}
              onChange={(event) => {
                const selected = repositories.find(
                  (repository) => repository.repo_name === event.target.value,
                );
                if (selected) dispatch(selectRepository(selected.repo_name));
                else dispatch(clearRepository());
              }}
              disabled={repositoryLoading || repositories.length === 0}
              className="h-10 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--foreground)] outline-none transition-[border-color,box-shadow] focus:border-[var(--border-strong)] focus:ring-1 focus:ring-[var(--primary-soft)] disabled:opacity-60"
            >
              <option value="">Select a repository</option>
              {repositories.map((repository) => (
                <option key={repository.repo_name} value={repository.repo_name}>
                  {repository.repo_name} · {repository.points.toLocaleString()} points
                </option>
              ))}
            </select>
            <p className="mt-1 text-[10px] text-[var(--muted)]">
              {activeRepository
                ? "Active: " + activeRepository.repo_name
                : "No repository selected"}
            </p>
          </div>
        </header>

        <section
          className="flex min-h-0 flex-1 flex-col"
          aria-label="Codebase conversation"
        >
          <div
            ref={conversationRef}
            role="log"
            aria-label="Conversation"
            aria-live="polite"
            className="relative min-h-0 flex-1 overflow-y-auto scroll-smooth py-5 motion-reduce:scroll-auto sm:py-7"
          >
            {messages.length === 0 && !loading ? (
              <div className="mx-auto flex min-h-full max-w-2xl flex-col justify-center py-8">
                <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--primary)] shadow-sm">
                  <Sparkles size={21} strokeWidth={1.6} aria-hidden="true" />
                </div>
                <h2 className="atlas-display mt-5 text-center text-xl font-semibold text-[var(--foreground)] sm:text-2xl">
                  What would you like to understand?
                </h2>
                <p className="mx-auto mt-2 max-w-md text-center text-sm leading-6 text-[var(--muted)]">
                  CodeSage will use the selected repository to ground its answer in your code.
                </p>

                {activeRepository ? (
                  <div className="mt-7 grid gap-2 sm:grid-cols-3">
                    {suggestedQuestions.map((question) => (
                      <button
                        key={question}
                        type="button"
                        onClick={() => setInput(question)}
                        className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-left text-xs leading-5 text-[var(--muted-strong)] transition-colors hover:border-[var(--primary)] hover:bg-[var(--surface-raised)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-soft)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)]"
                      >
                        <MessageSquare size={14} className="mb-2 text-[var(--primary)]" aria-hidden="true" />
                        {question}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="mt-7 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-4 py-5 text-center">
                    <p className="text-sm font-medium text-[var(--foreground)]">
                      {repositoryLoading
                        ? "Loading indexed repositories…"
                        : loadError
                          ? "The projects could not be loaded"
                          : "No repository selected"}
                    </p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {repositoryLoading
                        ? "After a quiet time, the free server needs about a minute to start."
                        : loadError
                        ? errorMessage(loadError)
                        : repositories.length > 0
                        ? "Choose a repository from the selector above or the sidebar."
                        : "Index a GitHub repository from the Overview page to start chatting."}
                    </p>
                  </div>
                )}
              </div>
            ) : (
                <div className="mx-auto flex max-w-[780px] flex-col gap-7">
                {shown.map((message, index) => (
                  <article
                    key={index}
                    ref={index === lastQuestion ? lastQuestionRef : undefined}
                    className={message.role === "user" ? "ml-auto flex w-full max-w-[88%] items-start justify-end gap-3 sm:max-w-[82%]" : "flex w-full items-start gap-3"}
                  >
                    {message.role === "assistant" && (
                      <span className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--primary-soft)] text-[var(--primary)]">
                        <Bot size={16} aria-hidden="true" />
                      </span>
                    )}

                    <div
                      className={
                        message.role === "user"
                          ? "min-w-0 rounded-2xl rounded-tr-md border border-[var(--primary)]/20 bg-[var(--primary-soft)] px-4 py-3.5"
                          : "min-w-0 flex-1 rounded-2xl rounded-tl-md border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 sm:px-5"
                      }
                    >
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[var(--muted)]">
                          {message.role === "user" ? "You" : "CodeSage"}
                        </span>
                        {message.role === "assistant" && (
                          <div className="flex items-center gap-2">
                            {message.source && (
                              <span className="rounded-full border border-[var(--primary)]/20 bg-[var(--primary-soft)] px-2 py-1 text-[9px] font-medium text-[var(--primary-strong)]">
                                Source · {sourceLabels[message.source]}
                              </span>
                            )}
                            <CopyButton
                              text={message.content}
                              label="Copy assistant answer"
                              className="rounded-md p-2 text-[var(--muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
                            />
                          </div>
                        )}
                      </div>
                      {message.role === "assistant" ? (
                        <AssistantAnswer content={message.content} />
                      ) : (
                        <p className="whitespace-pre-wrap text-sm leading-7 text-[var(--foreground)]">
                          {message.content}
                        </p>
                      )}
                    </div>

                    {message.role === "user" && (
                      <span className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]">
                        <UserRound size={15} aria-hidden="true" />
                      </span>
                    )}
                  </article>
                ))}

                {loading && (
                  <div className="flex items-start gap-3" aria-label="CodeSage is thinking">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--primary-soft)] text-[var(--primary)]">
                      <Bot size={16} aria-hidden="true" />
                    </span>
                    <div className="rounded-2xl rounded-tl-md border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5">
                      <span className="flex items-center gap-2 text-xs text-[var(--muted)]">
                        <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />
                        Reading the code…
                        <button
                          type="button"
                          onClick={stop}
                          className="rounded-md px-2 py-1 font-medium text-[var(--foreground)] underline underline-offset-2 hover:bg-[var(--surface-hover)]"
                        >
                          Stop
                        </button>
                      </span>
                      {slow && (
                        <p className="mt-2 text-xs text-[var(--muted)]">
                          This takes longer than usual. The free server may be starting, that can take about a minute.
                        </p>
                      )}
                    </div>
                  </div>
                )}
                <div aria-hidden="true" />
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-[var(--border)] bg-[var(--background)] pb-1 pt-4">
            {error && (
              <div role="alert" className="mx-auto mb-3 flex max-w-3xl items-start gap-2 rounded-lg border border-[var(--warning)] bg-[var(--warning-soft)] px-3 py-2.5 text-xs text-[var(--foreground)]">
                <span className="min-w-0 flex-1">{error}</span>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  aria-label="Dismiss error"
                  className="shrink-0 text-[var(--muted)] hover:text-[var(--foreground)]"
                >
                  ×
                </button>
              </div>
            )}

            <form
              onSubmit={submitForm}
              className="mx-auto max-w-[780px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-2 shadow-[0_8px_30px_var(--shadow)] transition-[border-color,box-shadow] focus-within:border-[var(--border-strong)] focus-within:shadow-[0_10px_34px_var(--shadow)]"
            >
              <textarea
                id="question-input"
                placeholder="Ask a question about the selected repository"
                aria-label="Question"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleComposerKeyDown}
                disabled={!activeRepository || loading}
                maxLength={MAX_QUESTION_CHARS}
                rows={2}
                className="max-h-40 min-h-16 w-full resize-y border-0 bg-transparent px-3 py-2 text-sm leading-6 text-[var(--foreground)] outline-none placeholder:text-[var(--muted)] disabled:cursor-not-allowed disabled:opacity-60 focus:border-[var(--border-strong)] focus:ring-1 focus:ring-[var(--primary-soft)]"
              />
              <div className="flex items-center justify-between gap-3 px-2 pb-1">
                <span className="text-[10px] text-[var(--muted)]">
                  Enter to send · Shift + Enter for a new line
                </span>
                <Button
                  type="submit"
                  aria-label="Submit question"
                  disabled={!canSubmit}
                  className="h-9 rounded-xl border-[var(--primary)] bg-[var(--primary)] px-3.5 text-[var(--background)] hover:bg-[var(--primary-strong)]"
                >
                  {loading ? (
                    <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <ArrowUp size={15} aria-hidden="true" />
                  )}
                  <span>Send</span>
                </Button>
              </div>
            </form>
            <p className="mx-auto mt-2 max-w-3xl text-center text-[9px] text-[var(--muted)]">
              Answers are generated from the selected repository and may need verification against source code.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
