import type { ReactNode } from "react";

const lines: [number, ReactNode, boolean][] = [
  [138, <><K>if</K>{" max_age "}<K>is not None</K>:</>, false],
  [139, <>{"    age = self.get_timestamp() - ts_int"}</>, true],
  [140, " ", false],
  [141, <>{"    "}<K>if</K>{" age > max_age:"}</>, true],
  [142, <>{"        "}<K>raise</K>{" SignatureExpired("}</>, true],
];

function K({ children }: { children: ReactNode }) {
  return <span className="text-[var(--code-keyword)]">{children}</span>;
}

/** Shows at once what people get: a question, an answer and its real place in the code. */
export function AnswerExample() {
  return (
    <figure>
      <div className="grid overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow)] md:grid-cols-2">
        <div className="p-6 sm:p-8">
          <p className="w-fit rounded-[var(--radius-lg)] bg-[var(--primary-soft)] px-4 py-3 font-medium text-[var(--foreground)]">
            How does it notice that a token is too old?
          </p>
          <p className="mt-5 max-w-[46ch] leading-relaxed text-[var(--muted-strong)]">
            It compares the time stored in the token with the time now. If the token is older than{" "}
            <code className="atlas-mono text-[0.9em] text-[var(--foreground)]">max_age</code>, it stops with an error.
          </p>
        </div>
        <div className="min-w-0 border-t border-[var(--code-line)] bg-[var(--code)] text-[var(--code-text)] md:border-l md:border-t-0">
          <p className="atlas-mono px-6 pt-6 text-xs text-[var(--code-muted)]">src/itsdangerous/timed.py</p>
          <pre tabIndex={0} aria-label="Lines 138 to 142 of timed.py" className="atlas-mono thin-scroll overflow-x-auto pb-6 pt-3 text-[13px] leading-7">
            {lines.map(([number, code, marked]) => (
              <span key={number} className={`flex w-max min-w-full whitespace-pre ${marked ? "bg-[var(--primary-soft)]" : ""}`}>
                <span aria-hidden="true" className="w-16 shrink-0 select-none pr-5 text-right text-[var(--code-muted)]">
                  {number}
                </span>
                <span className="pr-6">{code}</span>
              </span>
            ))}
          </pre>
        </div>
      </div>
      <figcaption className="mt-3 text-sm text-[var(--muted)]">
        An example from the open-source project itsdangerous.
      </figcaption>
    </figure>
  );
}
