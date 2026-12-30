import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ChatPage from "@/app/chat/page";
import { saveJob } from "@/lib/saved-job";
import { makeStore } from "@/lib/store";
import { fakeApi, type Call } from "@/test/fake-api";
import { ApplicationShell } from "./application-shell";

type Reply = { status?: number; body: unknown };
const REPOS = [{ repo_name: "owner/first", points: 1200 }];
const ctrlB = (target: Element | Window = window) => fireEvent.keyDown(target, { key: "b", ctrlKey: true });
const state = () => document.documentElement.dataset.sidebar;

async function open(page: React.ReactNode, answer?: (path: string) => Reply | Promise<Reply> | undefined): Promise<Call[]> {
  const calls = fakeApi((_, path) =>
    answer?.(path) ?? { body: path === "repos" ? REPOS : path === "metrics" ? { latency: [] } : { ingestion: true } });
  render(<Provider store={makeStore()}>{page}</Provider>);
  await act(async () => { await new Promise((done) => setTimeout(done, 30)); });
  return calls;
}

beforeEach(() => { window.localStorage.clear(); delete document.documentElement.dataset.sidebar; });
afterEach(() => { cleanup(); saveJob(null); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("Sidebar", () => {
  it("closes and opens with its button and remembers the choice", async () => {
    await open(<ApplicationShell />);
    fireEvent.click(screen.getByRole("button", { name: "Close sidebar" }));
    expect(state()).toBe("closed");
    expect(window.localStorage.getItem("codesage-sidebar")).toBe("closed");
    cleanup();
    await open(<ChatPage />);
    fireEvent.click(screen.getByRole("button", { name: "Open sidebar" }));
    expect(state()).toBe("open");
  });

  it("listens to Ctrl+B and Cmd+B, but not to other keys with B", async () => {
    await open(<ApplicationShell />);
    ctrlB();
    expect(state()).toBe("closed");
    fireEvent.keyDown(window, { key: "b", metaKey: true });
    expect(state()).toBe("open");
    fireEvent.keyDown(window, { key: "b" });
    fireEvent.keyDown(window, { key: "B", ctrlKey: true, shiftKey: true });
    expect(state()).toBe("open");
  });

  it("keeps the names of all links when it is closed", async () => {
    await open(<ApplicationShell />);
    ctrlB();
    for (const name of ["Overview", "Chat"]) {
      expect(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name })).toBeInTheDocument();
    }
  });

  it("still works when the browser does not allow saving", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    await open(<ApplicationShell />);
    ctrlB();
    expect(state()).toBe("closed");
  });

  it("is a drawer on phones: it takes the focus, closes with Escape and gives the focus back", async () => {
    await open(<ApplicationShell />);
    const menu = screen.getByRole("button", { name: "Menu" });
    menu.focus();
    fireEvent.click(menu);
    const drawer = screen.getByRole("dialog", { name: "Menu" });
    expect(drawer).toContainElement(document.activeElement as HTMLElement);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(menu).toHaveFocus();
  });
});

describe("Guard for patches 16 to 19: the sidebar does not disturb the page", () => {
  it("keeps the typed question and the running answer", async () => {
    let finish: (reply: Reply) => void = () => {};
    const calls = await open(<ChatPage />, (path) =>
      path === "chat" ? new Promise<Reply>((resolve) => { finish = resolve; }) : undefined);
    const box = screen.getByLabelText("Question");
    fireEvent.change(box, { target: { value: "How does it start?" } });
    ctrlB(box);
    expect(box).toHaveValue("How does it start?");
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(calls.filter((call) => call.path === "chat")).toHaveLength(1));
    ctrlB();
    await act(async () => finish({ body: { answer: "In main.py", source: "kb" } }));
    expect(await screen.findByText("In main.py")).toBeInTheDocument();
    expect(calls.filter((call) => call.path === "chat")).toHaveLength(1);
  });

  it("keeps the job and does not ask for its status more often", async () => {
    saveJob({ job_id: "abc", repo_name: "owner/new" });
    const calls = await open(<ApplicationShell />, (path) =>
      path === "ingest/abc"
        ? { body: { job_id: "abc", repo_name: "owner/new", status: "queued", stage: "queued", chunks_stored: null, error: null, elapsed_s: 5 } }
        : undefined);
    const asked = calls.length;
    ctrlB();
    ctrlB();
    await act(async () => { await new Promise((done) => setTimeout(done, 30)); });
    expect(screen.getByText("owner/new")).toBeInTheDocument();
    expect(calls).toHaveLength(asked);
  });
});

describe("Switched off", () => {
  const OFF = [["BFF_DISABLED", /switched off at the moment/i], ["UPSTREAM_NOT_CONFIGURED", /not connected to its server/i]] as const;
  const off = (code: string) => (path: string): Reply =>
    path === "config" ? { body: { ingestion: false } } : { status: 503, body: { error: code } };

  it.each(OFF)("shows one notice and no control that can't work (%s)", async (code, notice) => {
    await open(<ApplicationShell />, off(code));
    expect(screen.getAllByText(notice)).toHaveLength(1);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.queryByRole("link", { name: "Open chat" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open chat" })).toBeDisabled();
    const examples = screen.getByRole("list", { name: "Example questions" });
    expect(within(examples).queryAllByRole("link")).toHaveLength(0);
    for (const example of within(examples).getAllByRole("button")) expect(example).toBeDisabled();
    for (const name of ["Add a project", "Projects", "Response times"]) {
      expect(screen.queryByRole("heading", { name })).not.toBeInTheDocument();
      expect(screen.queryByRole("link", { name })).not.toBeInTheDocument();
    }
  });

  it.each(OFF)("says it once in the chat, too (%s)", async (code, notice) => {
    await open(<ChatPage />, off(code));
    expect(screen.getAllByText(notice)).toHaveLength(1);
    expect(screen.getByLabelText("Question")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Submit question" })).toBeDisabled();
  });

  it("also works when it is switched off while the page is open, and comes back with Refresh", async () => {
    let on = true;
    await open(<ApplicationShell />, (path) => (on ? undefined : off("BFF_DISABLED")(path)));
    expect(screen.getByRole("link", { name: "Open chat" })).toBeInTheDocument();
    on = false;
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Open chat" })).toBeDisabled());
    on = true;
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(screen.getByRole("link", { name: "Open chat" })).toBeInTheDocument());
  });
});
