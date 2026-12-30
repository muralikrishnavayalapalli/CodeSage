import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chooseProject } from "@/test/choose-project";
import { openPage, wait } from "@/test/open-page";
import ChatPage from "./page";

const ANSWERS = [
  { answer: "It starts in `src/main.py:10-20` and `src/app.py:5`.", source: "kb" },
  { answer: "Errors end in `src/errors.py:7-9`.", source: "kb" },
  { answer: "Hello! Ask me about the code.", source: "direct" },
];
let asked = 0;
const open = () => openPage(<ChatPage />, (path) => (path === "chat" ? { body: ANSWERS[asked++] } : undefined));
async function ask(question: string): Promise<void> {
  const box = screen.getByLabelText("Question");
  await waitFor(() => expect(box).toBeEnabled());
  fireEvent.change(box, { target: { value: question } });
  fireEvent.keyDown(box, { key: "Enter" });
  await wait();
}
const panel = () => screen.queryByRole("complementary", { name: "Sources" });
const narrow = () => vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));

beforeEach(() => { asked = 0; window.localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("Chat layout", () => {
  it("starts with a closed sources panel and says how many sources an answer has", async () => {
    await open();
    expect(panel()).not.toBeInTheDocument();
    await ask("Where does it start?");
    expect(panel()).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "2 sources" })).toHaveAttribute("aria-expanded", "false");
  });

  it("opens and closes the sources of an answer", async () => {
    await open();
    await ask("Where does it start?");
    fireEvent.click(screen.getByRole("button", { name: "2 sources" }));
    expect(within(panel() as HTMLElement).getByText("main.py")).toBeInTheDocument();
    expect(within(panel() as HTMLElement).getByText("Where does it start?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "2 sources" }));
    expect(panel()).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show sources" }));
    expect(panel()).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close sources" }));
    expect(panel()).not.toBeInTheDocument();
  });

  it("can show the sources of an older answer and follows a new one", async () => {
    await open();
    await ask("Where does it start?");
    await ask("How are errors handled?");
    fireEvent.click(screen.getByRole("button", { name: "2 sources" }));
    expect(within(panel() as HTMLElement).getByText("main.py")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "1 source" }));
    expect(within(panel() as HTMLElement).getByText("errors.py")).toBeInTheDocument();
    expect(within(panel() as HTMLElement).queryByText("main.py")).not.toBeInTheDocument();
    await ask("Hi");
    expect(panel()).toHaveTextContent(/general knowledge/i);
  });

  it("offers no sources button when an answer names no file", async () => {
    asked = 2;
    await open();
    await ask("Hi");
    expect(screen.getByText("General knowledge")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^\d+ sources?$/ })).not.toBeInTheDocument();
  });

  it("closes the panel when another project is chosen", async () => {
    await open();
    await ask("Where does it start?");
    fireEvent.click(screen.getByRole("button", { name: "2 sources" }));
    chooseProject("owner/second");
    await wait();
    expect(panel()).not.toBeInTheDocument();
  });

  it("shows the sources as a sheet on a phone, which closes with Escape", async () => {
    narrow();
    await open();
    await ask("Where does it start?");
    fireEvent.click(screen.getByRole("button", { name: "2 sources" }));
    const sheet = screen.getByRole("dialog", { name: "Sources" });
    expect(within(sheet).getByText("main.py")).toBeInTheDocument();
    expect(panel()).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
