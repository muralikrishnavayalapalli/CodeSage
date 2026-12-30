import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ChatPage from "@/app/chat/page";
import { ApplicationShell } from "@/components/shell/application-shell";
import { makeStore } from "@/lib/store";
import { fakeApi } from "@/test/fake-api";

const REPOS = [{ repo_name: "owner/first", points: 1200 }, { repo_name: "owner/second", points: 7 }];
let store: ReturnType<typeof makeStore>;

async function open(page: React.ReactNode, repos: unknown = REPOS, ingestion = true) {
  fakeApi((_, path) => ({ body: path === "repos" ? repos : path === "metrics" ? { latency: [] } : { ingestion } }));
  const view = render(<Provider store={store}>{page}</Provider>);
  await act(async () => { await new Promise((done) => setTimeout(done, 30)); });
  return view;
}

describe("Overview", () => {
  beforeEach(() => { window.localStorage.clear(); store = makeStore(); });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it("says what the app does and leads to the chat", async () => {
    await open(<ApplicationShell />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Ask questions about any code project");
    expect(screen.getByRole("link", { name: "Open chat" })).toHaveAttribute("href", "/chat");
    expect(within(screen.getByRole("list", { name: /example questions/i })).getAllByRole("link")).toHaveLength(3);
  });

  it("takes an example question along to the chat, but does not send it", async () => {
    await open(<ApplicationShell />);
    const example = within(screen.getByRole("list", { name: /example questions/i })).getAllByRole("link")[1];
    example.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(example);
    cleanup();
    await open(<ChatPage />);
    expect(screen.getByLabelText("Question")).toHaveValue(example.getAttribute("aria-label"));
    expect(vi.mocked(fetch).mock.calls.some(([input]) => (input as Request).url.endsWith("/chat"))).toBe(false);
  });

  it("names the selected project only once, on the overview and in the chat", async () => {
    await open(<ApplicationShell />);
    expect(screen.getAllByText(/owner\/first/)).toHaveLength(1);
    expect(screen.getByRole("radio", { name: /owner\/first/ })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: /owner\/second/ }));
    cleanup();
    await open(<ChatPage />);
    expect(document.body.textContent?.split("owner/second")).toHaveLength(2);
    expect(screen.getByTestId("repository-select")).toHaveTextContent("owner/second");
  });

  it("loads the projects again with Refresh", async () => {
    await open(<ApplicationShell />);
    const loads = () => vi.mocked(fetch).mock.calls.filter(([input]) => (input as Request).url.endsWith("/repos")).length;
    const before = loads();
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(loads()).toBe(before + 1));
  });

  it("shows the side panel only in the chat", async () => {
    await open(<ApplicationShell />);
    expect(screen.queryByRole("complementary", { name: /sources/i })).not.toBeInTheDocument();
    cleanup();
    await open(<ChatPage />);
    expect(screen.getByRole("complementary", { name: /sources/i })).toBeInTheDocument();
  });

  it("uses plain words and no small capital labels", async () => {
    for (const page of [<ApplicationShell key="a" />, <ChatPage key="b" />]) {
      const { container } = await open(page);
      expect(container.textContent).not.toMatch(/FastAPI|BFF|backend|workspace|onboarding|percentile|p95/i);
      expect(container.querySelector('[class~="uppercase"]')).toBeNull();
      cleanup();
    }
  });

  it("does not send people to an empty chat", async () => {
    await open(<ApplicationShell />, []);
    expect(screen.queryByRole("link", { name: "Open chat" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /add the first project/i })).toHaveAttribute("href", "#add-project");
    cleanup();
    store = makeStore();
    await open(<ApplicationShell />, [], false);
    expect(screen.getByText(/no project is ready yet/i)).toBeInTheDocument();
  });
});
