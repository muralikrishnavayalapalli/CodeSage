import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeStore } from "@/lib/store";
import { fakeApi } from "@/test/fake-api";
import { AddProjectForm } from "./add-project-form";
import { JobQueue } from "./job-queue";

const DAILY = "The daily Gemini embedding limit is reached. Try again tomorrow.";
type Status = { status: string; stage?: string; error?: string | null; attempts?: number };

let store: ReturnType<typeof makeStore>;
const status = (jobId: string, value: Status, elapsed = 1) => ({
  body: { job_id: jobId, repo_name: "o/r", stage: "Queued", chunks_stored: null, elapsed_s: elapsed, error: null, attempts: 0, max_attempts: 3, ...value },
});

function open(onComplete = vi.fn()) {
  render(<Provider store={store}><AddProjectForm onAdded={() => {}} /><JobQueue onComplete={onComplete} /></Provider>);
  return onComplete;
}
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
async function add(url = "https://github.com/o/r") {
  await pass(50);
  fireEvent.change(screen.getByLabelText(/address of a public github project/i), { target: { value: url } });
  fireEvent.click(screen.getByRole("button", { name: /^add project$/i }));
  await pass(50);
}

describe("Adding a project", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    window.localStorage.clear();
    store = makeStore();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("asks for the status at a calm pace, also when every answer is different", async () => {
    let elapsed = 0;
    const calls = fakeApi((method, path) => {
      if (path === "config") return { body: { ingestion: true } };
      if (method === "POST") return { body: { job_id: "a", repo_name: "o/r" } };
      return new Promise((done) => setTimeout(() => done(status("a", { status: "running" }, (elapsed += 0.2))), 100));
    });
    open();
    await add();
    await pass(30_000);
    expect(calls.filter((call) => call.path === "ingest/a").length).toBeLessThanOrEqual(12);
  });

  it("goes on after the first status request failed", async () => {
    let tries = 0;
    fakeApi((method, path) => {
      if (path === "config") return { body: { ingestion: true } };
      if (method === "POST") return { body: { job_id: "a", repo_name: "o/r" } };
      return ++tries === 1 ? { status: 502, body: { error: "UPSTREAM_UNAVAILABLE" } } : status("a", { status: "running", stage: "Reading code" });
    });
    open();
    await add();
    await pass(30_000);
    expect(screen.getByText("Reading code")).toBeInTheDocument();
  });

  it("still shows the job after the page was opened again", async () => {
    fakeApi((method, path) => {
      if (path === "config") return { body: { ingestion: true } };
      return method === "POST" ? { body: { job_id: "a", repo_name: "o/r" } } : status("a", { status: "running", stage: "Reading code" });
    });
    open();
    await add();
    cleanup();
    store = makeStore();
    open();
    await pass(100);
    expect(screen.getByText("o/r")).toBeInTheDocument();
    expect(screen.getByText("Reading code")).toBeInTheDocument();
  });

  it("does not take the result of the last job for the new job", async () => {
    let started = 0;
    let secondDone = false;
    fakeApi((method, path) => {
      if (path === "config") return { body: { ingestion: true } };
      if (method === "POST") return { body: { job_id: ++started === 1 ? "a" : "b", repo_name: "o/r" } };
      if (path === "ingest/a") return status("a", { status: "done", stage: "Indexed 5 chunks" });
      return new Promise((done) => setTimeout(() => done(status("b", { status: secondDone ? "done" : "running" })), 200));
    });
    const onComplete = open();
    await add();
    await pass(100);
    expect(onComplete).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await add("https://github.com/o/r2");
    expect(onComplete).toHaveBeenCalledTimes(1);
    secondDone = true;
    await pass(30_000);
    expect(onComplete).toHaveBeenCalledTimes(2);
  });

  it("says why a waiting job will be tried again", async () => {
    fakeApi((method, path) => {
      if (path === "config") return { body: { ingestion: true } };
      return method === "POST" ? { body: { job_id: "a", repo_name: "o/r" } } : status("a", { status: "queued", stage: "Retry queued", error: DAILY, attempts: 1 });
    });
    open();
    await add();
    await pass(100);
    expect(screen.getByText(/free daily limit/i)).toBeInTheDocument();
    expect(screen.getByText(/try 1 of 3/i)).toBeInTheDocument();
  });

  it("does not offer the form when adding projects is switched off", async () => {
    fakeApi(() => ({ body: { ingestion: false } }));
    open();
    await pass(100);
    expect(screen.queryByRole("button", { name: /^add project$/i })).not.toBeInTheDocument();
    expect(screen.getByText(/switched off/i)).toBeInTheDocument();
  });

  it("accepts the address of a page inside the repository", async () => {
    const calls = fakeApi((method, path) => {
      if (path === "config") return { body: { ingestion: true } };
      return method === "POST" ? { body: { job_id: "a", repo_name: "o/r" } } : status("a", { status: "queued" });
    });
    open();
    await add("github.com/o/r/tree/main?tab=readme#top");
    expect(calls.find((call) => call.method === "POST")?.body).toMatchObject({ repo_url: "https://github.com/o/r" });
  });

  it("shows no broken characters", async () => {
    fakeApi((method, path) => (path === "config" ? { body: { ingestion: true } } : method === "POST" ? new Promise(() => {}) : status("a", { status: "queued" })));
    open();
    await add();
    expect(document.body.textContent).not.toContain("â");
  });
});
