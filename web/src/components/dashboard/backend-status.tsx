import type { ConnectionState } from "./dashboard-types";

const content: Record<ConnectionState, { label: string; dot: string }> = {
  checking: { label: "Connecting", dot: "bg-[var(--control)]" },
  connected: { label: "Online", dot: "bg-[var(--primary)]" },
  disabled: { label: "Switched off", dot: "bg-[var(--warning-line)]" },
  unavailable: { label: "Server is starting", dot: "bg-[var(--warning-line)]" },
  "not-configured": { label: "Not connected", dot: "bg-[var(--destructive-line)]" },
  degraded: { label: "Some data is missing", dot: "bg-[var(--warning-line)]" },
};

export function BackendStatus({ state, labelClassName }: { state: ConnectionState; labelClassName?: string }) {
  const { label, dot } = content[state];
  return (
    <p role="status" className="group relative flex min-h-6 min-w-6 items-center gap-2 text-sm text-[var(--muted-strong)] sidebar-closed:justify-center">
      <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${dot}`} />
      <span className={labelClassName}>{label}</span>
    </p>
  );
}
