import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Home from "@/app/page";
import { off, openPage } from "@/test/open-page";

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("Home", () => {
  it("says what the app does and leads to the chat and the dashboard", async () => {
    await openPage(<Home />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Ask questions about any code project");
    expect(screen.getByRole("link", { name: "Open chat" })).toHaveAttribute("href", "/chat");
    expect(screen.getByRole("link", { name: "View dashboard" })).toHaveAttribute("href", "/dashboard");
  });

  it("shows nothing technical and does not ask the server for it", async () => {
    const calls = await openPage(<Home />);
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/pieces of code|response times|queue|refresh|owner\/first/i);
    expect(calls.map((call) => call.path)).not.toContain("metrics");
  });

  it("does not send people to an empty chat", async () => {
    await openPage(<Home />, (path) => (path === "repos" ? { body: [] } : undefined));
    expect(screen.queryByRole("link", { name: "Open chat" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add the first project" })).toHaveAttribute("href", "/dashboard");
    cleanup();
    await openPage(<Home />, (path) => ({ body: path === "repos" ? [] : { ingestion: false } }));
    expect(screen.getByRole("button", { name: "Open chat" })).toBeDisabled();
    expect(screen.getByText(/no project is ready yet/i)).toBeInTheDocument();
  });

  it.each([["BFF_DISABLED", /switched off at the moment/i], ["UPSTREAM_NOT_CONFIGURED", /not connected to its server/i]])(
    "shows one notice and no link that can't work (%s)",
    async (code, notice) => {
      await openPage(<Home />, off(code));
      expect(screen.getAllByText(notice)).toHaveLength(1);
      expect(screen.getAllByRole("alert")).toHaveLength(1);
      expect(screen.queryByRole("link", { name: "Open chat" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Open chat" })).toBeDisabled();
    },
  );
});
