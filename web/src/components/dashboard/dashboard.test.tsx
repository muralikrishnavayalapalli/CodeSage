import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BackendStatus } from "./backend-status";
import { MetricsSection } from "./metrics-section";
import { RepositorySection } from "./repository-section";
import type { LatencyMetric, Repository } from "./dashboard-types";

describe("Dashboard components", () => {
  it("shows the connected backend status", () => {
    render(<BackendStatus state="connected" />);

    expect(screen.getByRole("status")).toHaveTextContent("Online");
  });

  it("renders indexed repositories and invokes refresh", () => {
    const onRefresh = vi.fn();
    const onSelect = vi.fn();
    const repositories: Repository[] = [
      { repo_name: "owner/repo-a", points: 42 },
      { repo_name: "owner/repo-b", points: 18 },
    ];

    render(
      <RepositorySection
        result={{ status: "success", data: repositories }}
        loading={false}
        selected="owner/repo-a"
        onSelect={onSelect}
        onRefresh={onRefresh}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Projects" }),
    ).toBeInTheDocument();
    expect(screen.getByText("owner/repo-a")).toBeInTheDocument();
    expect(screen.getByText("42 pieces of code")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Refresh projects" }),
    );

    expect(onRefresh).toHaveBeenCalledOnce();
    expect(screen.getByRole("radio", { name: /repo-a/ })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: /repo-b/ }));
    expect(onSelect).toHaveBeenCalledWith("owner/repo-b");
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
        loading={false}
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
