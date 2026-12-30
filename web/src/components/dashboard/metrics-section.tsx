import { Gauge } from "lucide-react";
import { CardHeader, Surface } from "@/components/ui/primitives";
import type { DashboardResource, LatencyMetric } from "./dashboard-types";

const steps: Record<string, string> = {
  chat_total: "Whole answer",
  router: "Choose the path",
  rewrite_query: "Prepare the search",
  retrieve_kb: "Search the code",
  grade_kb: "Check the results",
  grade_kb_llm: "Check the results, AI part",
  generate_kb: "Write the answer",
  web_search: "Search the web",
  grade_web: "Check the web results",
  generate_web: "Write the answer from the web",
  direct: "General answer",
  fallback: "Nothing found",
  chat_error: "Failed questions",
};

function formatTime(milliseconds: number): string {
  if (milliseconds >= 1_000) return `${(milliseconds / 1_000).toFixed(1)} s`;
  return `${milliseconds.toLocaleString("en-US", { maximumFractionDigits: 0 })} ms`;
}

export function MetricsSection({
  result,
  loading,
}: {
  result: DashboardResource<LatencyMetric[]> | null;
  loading: boolean;
}) {
  const longest = Math.max(1, ...(result?.status === "success" ? result.data.map((metric) => metric.p50_ms) : []));

  return (
    <Surface as="section" id="response-times" aria-labelledby="response-times-heading" className="min-w-0 scroll-mt-6">
      <CardHeader icon={Gauge} id="response-times-heading" title="Response times" text="Since the server last started" />
      <div className="px-5 py-5 sm:px-6">
      {loading || !result ? (
        <p className="text-sm text-[var(--muted)]" aria-live="polite">Loading the times.</p>
      ) : result.status === "error" ? (
        <p className="text-sm text-[var(--muted-strong)]">The times could not be loaded.</p>
      ) : result.data.length === 0 ? (
        <p className="text-sm text-[var(--muted-strong)]">No question has been asked yet.</p>
      ) : (
        <div className="-mt-2 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-[var(--muted)]">
                <th scope="col" className="py-2 font-medium">Step</th>
                <th scope="col" className="hidden py-2 text-right font-medium sm:table-cell">Times run</th>
                <th scope="col" className="py-2 text-right font-medium">Usual</th>
                <th scope="col" className="py-2 text-right font-medium">Slow</th>
                <th scope="col" className="hidden py-2 text-right font-medium sm:table-cell">Slowest</th>
              </tr>
            </thead>
            <tbody>
              {result.data.map((metric) => (
                <tr key={metric.stage} className="border-t border-[var(--border)]">
                  <th scope="row" className="py-2.5 pr-3 font-normal text-[var(--foreground)]">
                    {steps[metric.stage] ?? metric.stage}
                    <span aria-hidden="true" className="mt-1.5 block h-1.5 max-w-40 overflow-hidden rounded-full bg-[var(--surface-hover)]">
                      <span
                        className="block h-full rounded-full bg-[var(--primary)]"
                        style={{ width: `${Math.max(3, (metric.p50_ms / longest) * 100)}%` }}
                      />
                    </span>
                  </th>
                  <td className="hidden py-2.5 text-right tabular-nums text-[var(--muted-strong)] sm:table-cell">{metric.count.toLocaleString("en-US")}</td>
                  <td className="py-2.5 text-right font-medium tabular-nums text-[var(--foreground)]">{formatTime(metric.p50_ms)}</td>
                  <td className="py-2.5 text-right tabular-nums text-[var(--muted-strong)]">{formatTime(metric.p95_ms)}</td>
                  <td className="hidden py-2.5 text-right tabular-nums text-[var(--muted-strong)] sm:table-cell">{formatTime(metric.p99_ms)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      </div>
    </Surface>
  );
}
