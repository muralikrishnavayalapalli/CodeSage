import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ChatPage from "@/app/chat/page";
import DashboardPage from "@/app/dashboard/page";
import { saveJob } from "@/lib/saved-job";
import { makeStore } from "@/lib/store";
import { off, openPage, wait } from "@/test/open-page";

const tab = (name: RegExp) => screen.getByRole("tab", { name });
const job = (value: object) => ({
  body: { job_id: "a", repo_name: "pallets/click", status: "queued", stage: "Queued", chunks_stored: null, error: null, elapsed_s: 5, ...value },
});

beforeEach(() => { window.localStorage.clear(); window.history.replaceState(null, "", "/dashboard"); });
afterEach(() => { cleanup(); saveJob(null); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("Dashboard", () => {
  it("shows one topic at a time and keeps it in the address", async () => {
    await openPage(<DashboardPage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Dashboard");
    expect(tab(/projects/i)).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("heading", { name: "Response times" })).not.toBeInTheDocument();
    fireEvent.click(tab(/system/i));
    expect(await screen.findByRole("heading", { name: "Response times" })).toBeInTheDocument();
    expect(screen.getByText("owner/first")).not.toBeVisible();
    expect(window.location.hash).toBe("#system");
    cleanup();
    await openPage(<DashboardPage />);
    expect(tab(/system/i)).toHaveAttribute("aria-selected", "true");
  });

  it("changes the tab with the arrow keys", async () => {
    await openPage(<DashboardPage />);
    tab(/projects/i).focus();
    fireEvent.keyDown(tab(/projects/i), { key: "ArrowRight" });
    await waitFor(() => expect(tab(/queue/i)).toHaveAttribute("aria-selected", "true"));
    expect(tab(/queue/i)).toHaveFocus();
    fireEvent.keyDown(tab(/queue/i), { key: "End" });
    await waitFor(() => expect(tab(/system/i)).toHaveFocus());
  });

  it("opens a project in the chat", async () => {
    const store = makeStore();
    await openPage(<DashboardPage />, undefined, store);
    const link = screen.getByRole("link", { name: "Open owner/second in the chat" });
    expect(link).toHaveAttribute("href", "/chat");
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    cleanup();
    await openPage(<ChatPage />, undefined, store);
    expect(screen.getByTestId("repository-select")).toHaveTextContent("owner/second");
  });

  it("adds a project in a dialog and then shows its job", async () => {
    const calls = await openPage(<DashboardPage />, (path, method) =>
      method === "POST" ? { body: { job_id: "a", repo_name: "pallets/click" } } : path === "ingest/a" ? job({}) : undefined);
    fireEvent.click(screen.getByRole("button", { name: "Add project" }));
    const dialog = screen.getByRole("dialog", { name: "Add a project" });
    const address = within(dialog).getByLabelText(/address of a public github project/i);
    expect(address).toHaveFocus();
    fireEvent.change(address, { target: { value: "https://github.com/pallets/click" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add project" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(tab(/queue/i)).toHaveAttribute("aria-selected", "true"));
    expect(await screen.findByText(/waiting for the worker/i)).toBeInTheDocument();
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(1);
  });

  it("only reads when adding projects is switched off", async () => {
    await openPage(<DashboardPage />, (path) => (path === "config" ? { body: { ingestion: false } } : undefined));
    expect(screen.queryByRole("button", { name: "Add project" })).not.toBeInTheDocument();
    expect(screen.getByText(/adding projects is switched off/i)).toBeInTheDocument();
    expect(screen.getByText("owner/first")).toBeInTheDocument();
  });

  it("notices a finished job also while another tab is open", async () => {
    saveJob({ job_id: "a", repo_name: "pallets/click" });
    const calls = await openPage(<DashboardPage />, (path) => (path === "ingest/a" ? job({ status: "done", chunks_stored: 9 }) : undefined));
    expect(tab(/projects/i)).toHaveAttribute("aria-selected", "true");
    await wait();
    expect(calls.filter((call) => call.path === "repos")).toHaveLength(2);
  });

  it("tells which part answers", async () => {
    await openPage(<DashboardPage />, (path) => (path === "repos" ? { status: 500, body: { error: "UPSTREAM_ERROR" } } : undefined));
    fireEvent.click(tab(/system/i));
    const parts = await screen.findByRole("list", { name: "Parts of the app" });
    expect(within(parts).getByText("Server").closest("li")).toHaveTextContent("Works");
    expect(within(parts).getByText("Project storage").closest("li")).toHaveTextContent("Has a problem");
  });

  it.each([["BFF_DISABLED", /switched off at the moment/i], ["UPSTREAM_NOT_CONFIGURED", /not connected to its server/i]])(
    "shows one notice and no empty tabs when nothing can work (%s)",
    async (code, notice) => {
      await openPage(<DashboardPage />, off(code));
      expect(screen.getAllByText(notice)).toHaveLength(1);
      expect(screen.getAllByRole("alert")).toHaveLength(1);
      expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    },
  );

  it("comes back with Refresh after it was switched off", async () => {
    let on = true;
    await openPage(<DashboardPage />, (path) => (on ? undefined : off("BFF_DISABLED")(path)));
    on = false;
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(screen.queryByRole("tab")).not.toBeInTheDocument());
    on = true;
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(tab(/projects/i)).toBeInTheDocument());
  });
});

describe("Dashboard and chat", () => {
  it("name the chosen project only once in the chat and show the side panel only there", async () => {
    await openPage(<DashboardPage />);
    expect(screen.queryByRole("complementary", { name: "Sources" })).not.toBeInTheDocument();
    cleanup();
    await openPage(<ChatPage />);
    expect(screen.getByRole("complementary", { name: "Sources" })).toBeInTheDocument();
    expect(document.body.textContent?.split("owner/first")).toHaveLength(2);
  });

  it("use plain words and no small capital labels", async () => {
    for (const page of [<DashboardPage key="a" />, <ChatPage key="b" />]) {
      await openPage(page);
      expect(document.body.textContent).not.toMatch(/FastAPI|BFF|backend|workspace|onboarding|percentile|p95/i);
      expect(document.querySelector('[class~="uppercase"]')).toBeNull();
      cleanup();
    }
  });

  it("leads from an empty chat to the dashboard", async () => {
    await openPage(<ChatPage />, (path) => (path === "repos" ? { body: [] } : undefined));
    expect(within(screen.getByRole("main")).getByRole("link", { name: /dashboard/i })).toHaveAttribute("href", "/dashboard");
  });
});
