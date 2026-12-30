"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent, ReactNode, ReactElement } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import {
  ArrowUp,
  Code2,
  Check,
  Copy,
  LoaderCircle,
  Menu,
  FileSearch,
  X,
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
import { Button, IconTile } from "@/components/ui/primitives";
import { examples } from "@/lib/example-questions";
import { selectDraft, setDraft } from "@/lib/features/composer/composerSlice";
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
              <div className="my-4 overflow-hidden rounded-[var(--radius-md)] border border-[var(--code-line)] bg-[var(--code)] text-[var(--code-text)]">
                <div className="flex items-center justify-between border-b border-[var(--code-line)] py-1 pl-4 pr-1.5">
                  <span className="atlas-mono text-xs text-[var(--code-muted)]">
                    {language}
                  </span>

                  <CopyButton
                    text={codeText}
                    label="Copy code"
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-[var(--radius-sm)] px-2 text-xs text-[var(--code-text)] outline-offset-[-2px] hover:underline focus-visible:outline-[var(--code-title)]"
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
  const draft = useAppSelector(selectDraft);
  const [input, setInput] = useState(draft); // an example question from the overview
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
    if (draft) dispatch(setDraft("")); // use it only once
  }, [dispatch, draft]);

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
      setError({ text: errorMessage(requestError), temporary: isTemporary(requestError) });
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
  const off = isSwitchedOff(repositoriesQuery.error);
  const canSubmit = Boolean(activeRepository && !off && input.trim() && !loading);
  const repositoryLoading = repositoriesQuery.isLoading;
  const loadError = off || repositories.length === 0 ? repositoriesQuery.error : undefined;

  return (
    <main className="min-w-0">
      <div className="mx-auto flex h-dvh w-full max-w-[960px] min-w-0 flex-col px-4 pt-4 sm:px-8 xl:pt-7">
        <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-[var(--border-strong)] pb-4">
          <div className="flex items-center gap-2">
            <Button onClick={onOpenNavigation} aria-label="Open menu" className="size-10 px-0 xl:hidden">
              <Menu size={16} aria-hidden="true" />
            </Button>
            <div>
              <h1 className="atlas-display text-2xl leading-tight text-[var(--foreground)] sm:text-[1.75rem]">Chat</h1>
              <p className="mt-0.5 hidden text-sm text-[var(--muted)] sm:block">Ask in your own words, one project at a time</p>
            </div>
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-[380px]">
            <label htmlFor="repository-select" className="sr-only text-sm text-[var(--muted-strong)] sm:not-sr-only">
              Project
            </label>
            <select
              id="repository-select"
              data-testid="repository-select"
              value={activeRepository?.repo_name ?? ""}
              onChange={(event) => {
                const name = event.target.value;
                dispatch(name ? selectRepository(name) : clearRepository());
              }}
              disabled={off || repositoryLoading || repositories.length === 0}
              className="h-10 w-full min-w-0 rounded-[var(--radius-md)] border border-[var(--control)] bg-[var(--surface)] px-2.5 text-base text-[var(--foreground)] disabled:opacity-60 sm:text-sm"
            >
              <option value="">Choose a project</option>
              {repositories.map((repository) => (
                <option key={repository.repo_name} value={repository.repo_name}>
                  {repository.repo_name}
                </option>
              ))}
            </select>
            <Button onClick={onOpenInspector} aria-label="Show sources" className="size-10 shrink-0 px-0 xl:hidden">
              <FileSearch size={16} aria-hidden="true" />
            </Button>
          </div>
        </header>

        <div
          ref={conversationRef}
          role="log"
          aria-label="Conversation"
          aria-live="polite"
          className="relative min-h-0 flex-1 overflow-y-auto scroll-smooth py-7 motion-reduce:scroll-auto"
        >
          {shown.length === 0 ? (
            <div className="flex min-h-full flex-col justify-end pb-2">
              {activeRepository && !off ? (
                <>
                  <h2 className="atlas-display text-[1.75rem] leading-tight text-[var(--foreground)]">
                    What would you like to understand?
                  </h2>
                  <ul aria-label="Example questions" className="mt-5 grid gap-3 md:grid-cols-3">
                    {examples.map(({ question, hint, icon }) => (
                      <li key={question}>
                        <button
                          type="button"
                          aria-label={question}
                          onClick={() => {
                            setInput(question);
                            document.getElementById("question-input")?.focus();
                          }}
                          className="flex h-full w-full items-center gap-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 text-left shadow-[var(--shadow)] transition-colors hover:border-[var(--primary)] md:flex-col md:items-start"
                        >
                          <IconTile icon={icon} />
                          <span>
                            <span className="block font-semibold leading-snug text-[var(--foreground)]">{question}</span>
                            <span className="mt-0.5 block text-sm leading-snug text-[var(--muted)]">{hint}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <>
                  <h2 className="atlas-display text-[1.75rem] leading-tight text-[var(--foreground)]">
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
                          : "Add one on the overview page. You can ask questions as soon as its code has been read."}
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="grid gap-5">
              {shown.map((message, index) =>
                message.role === "user" ? (
                  <article key={index} ref={index === lastQuestion ? lastQuestionRef : undefined} aria-label="Your question">
                    <p className="ml-auto w-fit max-w-[min(100%,56ch)] whitespace-pre-wrap break-words rounded-[var(--radius-lg)] bg-[var(--primary-soft)] px-4 py-3 text-[0.9375rem] leading-relaxed text-[var(--foreground)]">
                      {message.content}
                    </p>
                  </article>
                ) : (
                  <article
                    key={index}
                    aria-label="Answer"
                    className="min-w-0 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow)]"
                  >
                    <div className="flex items-center gap-2.5 border-b border-[var(--border)] py-2 pl-4 pr-2 text-sm sm:pl-5">
                      <IconTile icon={Code2} className="size-8" />
                      <span className="font-semibold text-[var(--foreground)]">CodeSage</span>
                      <span className="ml-auto text-[var(--muted)]">{message.source && sourceLabels[message.source]}</span>
                      <CopyButton
                        text={message.content}
                        label="Copy answer"
                        className="inline-flex size-9 items-center justify-center rounded-[var(--radius-md)] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
                      />
                    </div>
                    <div className="px-4 py-4 sm:px-5">
                      <AssistantAnswer content={message.content} />
                    </div>
                  </article>
                ),
              )}

              {loading && (
                <div className="text-sm text-[var(--muted-strong)]">
                  <p className="flex items-center gap-2.5">
                    <LoaderCircle size={15} className="animate-spin text-[var(--primary)] motion-reduce:animate-none" aria-hidden="true" />
                    Reading the code
                    <button type="button" onClick={stop} className="min-h-9 px-1 font-medium text-[var(--foreground)] underline underline-offset-4">
                      Stop
                    </button>
                  </p>
                  {slow && (
                    <p className="mt-1">This takes longer than usual. The free server may be starting, that can take about a minute.</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="shrink-0 pb-4">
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
            className="rounded-[var(--radius-lg)] border border-[var(--control)] bg-[var(--surface)] p-2 shadow-[var(--shadow)] focus-within:border-[var(--focus)] focus-within:ring-1 focus-within:ring-[var(--focus)]"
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
              rows={2}
              className="max-h-40 min-h-14 w-full resize-none border-0 bg-transparent px-2.5 py-2 text-base leading-6 text-[var(--foreground)] outline-none [field-sizing:content] placeholder:text-[var(--muted)] disabled:cursor-not-allowed sm:text-[0.9375rem]"
            />
            <div className="flex items-center justify-between gap-3 pl-2.5">
              <span className="text-xs text-[var(--muted)]">Answers can be wrong. Check them in the code.</span>
              <Button type="submit" variant="primary" aria-label="Submit question" disabled={!canSubmit}>
                Send
                <ArrowUp size={15} aria-hidden="true" />
              </Button>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}
