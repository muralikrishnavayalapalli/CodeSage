import type { ConnectionState } from "./dashboard-types";
import type { AppState } from "@/lib/use-app-state";

const words: Partial<Record<ConnectionState, { text: string; dot: string }>> = {
  checking: { text: "Checking", dot: "bg-[var(--control)]" },
  connected: { text: "Works", dot: "bg-[var(--primary)]" },
  unavailable: { text: "Does not answer yet", dot: "bg-[var(--warning-line)]" },
};
const problem = { text: "Has a problem", dot: "bg-[var(--destructive-line)]" };

export function AppParts({ parts }: { parts: AppState["parts"] }) {
  const rows = [
    { name: "Server", about: "Answers the questions", state: parts.server },
    { name: "Project storage", about: "Holds the code that was read", state: parts.storage },
  ];
  return (
    <section aria-labelledby="parts-heading">
      <h2 id="parts-heading" className="atlas-display text-xl text-[var(--foreground)]">
        Health
      </h2>
      <ul aria-label="Parts of the app" className="mt-4 border-t border-[var(--border)]">
        {rows.map(({ name, about, state }) => {
          const { text, dot } = words[state] ?? problem;
          return (
            <li key={name} className="flex min-h-16 items-center justify-between gap-4 border-b border-[var(--border)] py-3">
              <span>
                <span className="block font-semibold text-[var(--foreground)]">{name}</span>
                <span className="block text-sm text-[var(--muted)]">{about}</span>
              </span>
              <span className="flex shrink-0 items-center gap-2 text-sm text-[var(--foreground)]">
                <span aria-hidden="true" className={`size-2 rounded-full ${dot}`} />
                {text}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
