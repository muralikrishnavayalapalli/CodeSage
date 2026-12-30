import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeStore } from "@/lib/store";
import { fakeApi } from "@/test/fake-api";
import ChatPage from "./page";

const REPOS = [{ repo_name: "owner/a", points: 1 }, { repo_name: "owner/b", points: 2 }];
const wait = (ms = 20) => act(async () => { await new Promise((done) => setTimeout(done, ms)); });

type Answer = Parameters<typeof fakeApi>[0];
async function open(chat: Answer, repos: ReturnType<Answer> = { body: REPOS }) {
  const calls = fakeApi((method, path, body) => (path === "repos" ? repos : chat(method, path, body)));
  render(<Provider store={makeStore()}><ChatPage /></Provider>);
  await wait();
  return calls;
}
function ask(question: string) {
  fireEvent.change(screen.getByLabelText("Question"), { target: { value: question } });
  fireEvent.keyDown(screen.getByLabelText("Question"), { key: "Enter" });
}

describe("Chat states", () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it("never shows an answer about one repository in the chat of another", async () => {
    let finish: (reply: { body: unknown }) => void = () => {};
    await open(() => new Promise<{ body: unknown }>((done) => { finish = done; }));
    ask("What is in A?");
    await wait();
    fireEvent.change(screen.getByTestId("repository-select"), { target: { value: "owner/b" } });
    await wait();
    expect(screen.getByLabelText("Question")).toBeEnabled();
    finish({ body: { answer: "Secret of A", source: "kb" } });
    await wait();
    expect(screen.queryByText("Secret of A")).not.toBeInTheDocument();
  });

  it.each([
    [429, "EMBEDDING_DAILY_LIMIT", /free daily limit/i],
    [429, "EMBEDDING_MINUTE_LIMIT", /wait a minute/i],
    [503, "LLM_BUSY", /models are busy/i],
    [502, "UPSTREAM_UNAVAILABLE", /may be asleep/i],
    [500, "UPSTREAM_REQUEST_FAILED", /something went wrong/i],
  ])("explains error %i %s in plain words", async (status, code, text) => {
    await open(() => ({ status, body: { error: code } }));
    ask("Hello?");
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(screen.queryByText(new RegExp(code))).not.toBeInTheDocument();
    expect(screen.getByLabelText("Question")).toHaveValue("Hello?");
  });

  it("shows the question while the answer is on its way", async () => {
    await open(() => new Promise(() => {}));
    ask("How does it work?");
    await wait();
    expect(screen.getByRole("log")).toHaveTextContent("How does it work?");
  });

  it("can go on after a very long answer", async () => {
    const calls = await open(() => ({ body: { answer: "x".repeat(13_000), source: "kb" } }));
    ask("First");
    await waitFor(() => expect(screen.getByLabelText("Question")).toBeEnabled());
    ask("Second");
    await waitFor(() => expect(calls.filter((call) => call.path === "chat")).toHaveLength(2));
    const { history } = calls.at(-1)?.body as { history: { content: string }[] };
    expect(history.every((message) => message.content.length <= 12_000)).toBe(true);
  });

  it("does not send a word that is still being composed", async () => {
    const calls = await open(() => ({ body: { answer: "ok", source: "kb" } }));
    fireEvent.change(screen.getByLabelText("Question"), { target: { value: "నమ" } });
    fireEvent.keyDown(screen.getByLabelText("Question"), { key: "Enter", isComposing: true });
    await wait();
    expect(calls.some((call) => call.path === "chat")).toBe(false);
  });

  it("does not blame a missing project when the server is asleep", async () => {
    await open(() => ({ body: {} }), { status: 504, body: { error: "UPSTREAM_TIMEOUT" } });
    expect(screen.queryByText(/index a github repository/i)).not.toBeInTheDocument();
    expect(screen.getByText(/may be asleep/i)).toBeInTheDocument();
  });

  it("finds file references in the forms that the model really uses", async () => {
    await open(() => ({ body: { answer: "See `src/A.java:10\u201120` and src/b.ts (lines 5\u20139).", source: "kb" } }));
    ask("Where?");
    expect((await screen.findAllByText("src/A.java:10-20")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("src/b.ts:5-9").length).toBeGreaterThan(0);
  });
});
