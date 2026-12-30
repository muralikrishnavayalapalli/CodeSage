import type { ChatSource } from "@/lib/services/codesageApi";
import { findReferences } from "@/lib/source-references";

export type AnsweredQuestion = { question: string; answer: string; source: ChatSource };

const origins: Record<ChatSource, string> = {
  kb: "This answer was written from the code of the project.",
  web: "This answer was written from web pages, not from the project.",
  direct: "This answer is general knowledge. The code was not searched.",
  fallback: "The search found no code that answers this question.",
};

export function SourcesPanel({ shown, open }: { shown: AnsweredQuestion | null; open: boolean }) {
  if (!shown) {
    return (
      <p className="leading-relaxed text-[var(--muted-strong)]">
        The files and lines of an answer appear here, so you can check it.
      </p>
    );
  }

  const references = findReferences(shown.answer);
  return (
    <>
      {open && (
        <p className="line-clamp-3 break-words font-semibold leading-snug text-[var(--foreground)]">{shown.question}</p>
      )}
      <p className="mt-2 text-sm leading-relaxed text-[var(--muted-strong)]">{origins[shown.source]}</p>
      {references.length > 0 ? (
        <ul aria-label="Files in this answer" className="mt-6 border-t border-[var(--border)]">
          {references.map((reference) => {
            const [path, lines] = reference.split(/:(?=\d)/);
            const cut = path.lastIndexOf("/") + 1;
            return (
              <li key={reference} title={reference} className="border-b border-[var(--border)] py-3.5">
                <p className="atlas-mono break-words text-sm font-medium leading-5 text-[var(--foreground)]">{path.slice(cut)}</p>
                <p className="mt-1 break-words text-[13px] leading-5 text-[var(--muted)]">
                  {cut > 0 && `${path.slice(0, cut - 1)}, `}
                  {lines.includes("-") ? "lines" : "line"} {lines.replace("-", " to ")}
                </p>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-4 text-sm leading-relaxed text-[var(--muted)]">It names no file with line numbers.</p>
      )}
    </>
  );
}
