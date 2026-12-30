import { act, cleanup, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeStore } from "@/lib/store";
import { fakeApi } from "@/test/fake-api";
import { ApplicationShell } from "./application-shell";

const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe("Connection state", () => {
  beforeEach(() => { vi.useFakeTimers(); window.localStorage.clear(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it.each([
    [503, "BFF_DISABLED", "Access disabled"],
    [503, "UPSTREAM_NOT_CONFIGURED", "Backend not configured"],
    [504, "UPSTREAM_TIMEOUT", "Backend unavailable"],
  ])("names the real reason for %i %s", async (status, code, label) => {
    fakeApi(() => ({ status, body: { error: code } }));
    render(<Provider store={makeStore()}><ApplicationShell /></Provider>);
    await pass(100);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it("tries again by itself while the free server wakes up", async () => {
    let awake = false;
    fakeApi((_, path) => {
      if (!awake) return { status: 504, body: { error: "UPSTREAM_TIMEOUT" } };
      if (path === "config") return { body: { ingestion: false } };
      return { body: path === "metrics" ? { latency: [] } : [{ repo_name: "o/r", points: 3 }] };
    });
    render(<Provider store={makeStore()}><ApplicationShell /></Provider>);
    await pass(100);
    awake = true;
    await pass(30_000);
    expect(screen.getByText("Connected")).toBeInTheDocument();
  });
});
