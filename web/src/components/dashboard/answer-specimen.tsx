const lines: [number, React.ReactNode, boolean][] = [
  [138, <><K>if</K>{" max_age "}<K>is not None</K>:</>, false],
  [139, <>{"    age = self.get_timestamp() - ts_int"}</>, true],
  [140, " ", false],
  [141, <>{"    "}<K>if</K>{" age > max_age:"}</>, true],
  [142, <>{"        "}<K>raise</K>{" SignatureExpired("}</>, true],
];

function K({ children }: { children: React.ReactNode }) {
  return <span className="text-[var(--code-keyword)]">{children}</span>;
}

/** A real question and its real place in the code, so visitors see at once what they get. */
export function AnswerSpecimen() {
  return (
    <figure className="min-w-0">
      <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow)]">
        <div className="px-5 pb-5 pt-4">
          <p className="atlas-display text-lg text-[var(--foreground)]">How does it notice that a token is too old?</p>
          <p className="mt-2 text-sm leading-relaxed text-[var(--muted-strong)]">
            It compares the time stored in the token with the time now. If the token is older than{" "}
            <code className="atlas-mono text-[0.92em]">max_age</code>, it stops with an error.
          </p>
        </div>
        <div className="border-t border-[var(--code-line)] bg-[var(--code)] text-[var(--code-text)]">
          <p className="atlas-mono px-5 pt-3 text-xs text-[var(--code-muted)]">src/itsdangerous/timed.py</p>
          <pre tabIndex={0} aria-label="Lines 138 to 142 of timed.py" className="atlas-mono overflow-x-auto py-3 text-[13px] leading-6">
            {lines.map(([number, code, marked]) => (
              <span
                key={number}
                className={`flex w-max min-w-full whitespace-pre ${marked ? "bg-[color-mix(in_srgb,var(--code-title)_14%,transparent)]" : ""}`}
              >
                <span aria-hidden="true" className="w-14 shrink-0 select-none pr-4 text-right text-[var(--code-muted)]">
                  {number}
                </span>
                <span className="pr-5">{code}</span>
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
