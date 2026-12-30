import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BackendStatus } from "./backend-status";
import { MetricsSection } from "./metrics-section";
import { ProjectList } from "./project-list";
import type { LatencyMetric, Repository } from "./dashboard-types";

describe("Dashboard components", () => {
  it("shows the connected backend status", () => {
    render(<BackendStatus state="connected" />);

    expect(screen.getByRole("status")).toHaveTextContent("Online");
  });

  it("lists the projects and selects one", () => {
    const onSelect = vi.fn();
    const repositories: Repository[] = [
      { repo_name: "owner/repo-a", points: 42 },
      { repo_name: "owner/repo-b", points: 18 },
    ];

    render(
      <ProjectList
        result={{ status: "success", data: repositories }}
        onSelect={onSelect}
      />,
    );

    const row = screen.getByText("owner/repo-b").closest("li") as HTMLElement;
    expect(row).toHaveTextContent("18 pieces of code");
    const link = within(row).getByRole("link");
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith("owner/repo-b");
  });

  it("renders latency samples with formatted percentile values", () => {
    const metrics: LatencyMetric[] = [
      {
        stage: "retrieve_kb",
        count: 10,
        p50_ms: 12.4,
        p95_ms: 820,
        p99_ms: 3075,
      },
    ];

    render(
      <MetricsSection
        result={{ status: "success", data: metrics }}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Response times" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("Search the code")).toBeInTheDocument();
    expect(screen.getByText("12 ms")).toBeInTheDocument();
    expect(screen.getByText("820 ms")).toBeInTheDocument();
    expect(screen.getByText("3.1 s")).toBeInTheDocument();
  });
});
