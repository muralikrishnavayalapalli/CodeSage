import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProjectSelect } from "./project-select";

const FEW = ["pallets/itsdangerous", "spring-projects/spring-petclinic", "sindresorhus/p-queue"];
const MANY = [...FEW, ...Array.from({ length: 30 }, (_, index) => `team/service-${index + 1}`)];
const onSelect = vi.fn();

function show(projects = FEW, selected: string | null = FEW[0], disabled = false) {
  render(
    <div>
      <ProjectSelect projects={projects} selected={selected} onSelect={onSelect} disabled={disabled} placeholder="Choose a project" />
      <button type="button">Outside</button>
    </div>,
  );
  return screen.getByRole("button", { name: /^Project/ });
}
const press = (key: string) => fireEvent.keyDown(document.activeElement as Element, { key });
const active = () => document.getElementById(document.activeElement?.getAttribute("aria-activedescendant") ?? "");

describe("Project selector", () => {
  beforeEach(() => onSelect.mockReset());
  afterEach(cleanup);

  it("says its name and the chosen project", () => {
    const button = show();
    expect(button).toHaveAccessibleName("Project pallets/itsdangerous");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("marks the chosen row and takes a new one with a click", () => {
    const button = show();
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    const rows = within(screen.getByRole("listbox", { name: "Project" })).getAllByRole("option");
    expect(rows.map((row) => row.getAttribute("aria-selected"))).toEqual(["true", "false", "false"]);
    fireEvent.click(rows[1]);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(FEW[1]);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it("does not report the project that is already chosen, so the chat is kept", () => {
    fireEvent.click(show());
    fireEvent.click(screen.getAllByRole("option")[0]);
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("works with the keyboard", () => {
    const button = show();
    button.focus();
    press("ArrowDown");
    expect(active()).toHaveTextContent("itsdangerous");
    press("ArrowUp");
    expect(active()).toHaveTextContent("p-queue");
    press("Home");
    press("ArrowDown");
    press("Enter");
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(FEW[1]);
    expect(button).toHaveFocus();
  });

  it("jumps to a project by its first letter in a short list", () => {
    fireEvent.click(show());
    press("s");
    expect(active()).toHaveTextContent("spring-petclinic");
  });

  it("closes without a change with Escape, a click outside or Tab", () => {
    const button = show();
    fireEvent.click(button);
    press("Escape");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    fireEvent.click(button);
    fireEvent.pointerDown(screen.getByRole("button", { name: "Outside" }));
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    fireEvent.click(button);
    press("Tab");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("offers a search only for a long list", () => {
    fireEvent.click(show());
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    cleanup();
    fireEvent.click(show(MANY));
    const search = screen.getByRole("combobox", { name: "Search projects" });
    expect(search).toHaveFocus();
    fireEvent.change(search, { target: { value: "PETCLINIC" } });
    expect(screen.getAllByRole("option")).toHaveLength(1);
    press("Enter");
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(FEW[1]);
  });

  it("says when the search finds nothing", () => {
    fireEvent.click(show(MANY));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "zzz" } });
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    expect(screen.getByRole("status")).toHaveTextContent("No project matches “zzz”");
    press("Enter");
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("does not choose while a word is being composed", () => {
    fireEvent.click(show(MANY));
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter", isComposing: true });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("can't be opened when it is disabled", () => {
    const button = show([], null, true);
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent("Choose a project");
  });
});
