"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

const SEARCH_FROM = 8; // with fewer projects, reading the list is faster than typing

function split(project: string): { owner: string; name: string } {
  const slash = project.indexOf("/");
  return { owner: project.slice(0, Math.max(0, slash)), name: project.slice(slash + 1) };
}

export function ProjectSelect({
  projects,
  selected,
  onSelect,
  disabled = false,
  placeholder,
}: {
  projects: string[];
  selected: string | null;
  onSelect: (project: string) => void;
  disabled?: boolean;
  placeholder: string;
}) {
  const id = useId();
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const shown = open && !disabled;
  const searchable = projects.length >= SEARCH_FROM;
  const found = projects.filter((project) => project.toLowerCase().includes(query.trim().toLowerCase()));
  const activeId = found.length > 0 ? `${id}-${active}` : undefined;

  function show(): void {
    setQuery("");
    setActive(Math.max(0, projects.indexOf(selected ?? "")));
    setOpen(true);
  }

  function close(): void {
    setOpen(false);
    trigger.current?.focus();
  }

  function choose(project: string | undefined): void {
    if (!project) return;
    if (project !== selected) onSelect(project);
    close();
  }

  useEffect(() => {
    if (!shown) return;
    (search.current ?? list.current)?.focus();
    const closeOutside = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [shown]);

  useEffect(() => {
    // jsdom has no scrollIntoView
    if (shown && activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: "nearest" });
  }, [shown, activeId]);

  function handleListKey(event: KeyboardEvent): void {
    if (event.nativeEvent.isComposing) return;
    const last = found.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: active >= last ? 0 : active + 1,
      ArrowUp: active <= 0 ? last : active - 1,
      ...(searchable ? {} : { Home: 0, End: last }), // in the search box they move the cursor
    };
    if (event.key in moves) {
      event.preventDefault();
      setActive(Math.max(0, moves[event.key]));
    } else if (event.key === "Enter" || (event.key === " " && !searchable)) {
      event.preventDefault();
      choose(found[active]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "Tab") {
      close(); // the browser then moves on from the button
    } else if (!searchable && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const letter = event.key.toLowerCase();
      const order = found.map((_, index) => (active + 1 + index) % found.length);
      const next = order.find((index) => split(found[index]).name.toLowerCase().startsWith(letter));
      if (next !== undefined) setActive(next);
    }
  }

  const current = selected ? split(selected) : null;

  return (
    <div ref={wrapper} className="flex min-w-0 flex-1 items-center gap-2.5">
      <span id={`${id}-label`} className="sr-only text-sm text-[var(--muted-strong)] sm:not-sr-only">
        Project
      </span>
      {/* On a phone the list is as wide as the header, from sm on as wide as the button. */}
      <div className="flex min-w-0 flex-1 sm:relative">
        <button
          ref={trigger}
          id={`${id}-button`}
          type="button"
          data-testid="repository-select"
          aria-labelledby={`${id}-label ${id}-button`}
          aria-haspopup="listbox"
          aria-expanded={shown}
          aria-controls={shown ? `${id}-list` : undefined}
          disabled={disabled}
          onClick={() => (shown ? close() : show())}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              show();
            }
          }}
          className={cn(
            "flex h-11 min-w-0 flex-1 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--control)] bg-[var(--surface)] pl-3.5 pr-3 text-left text-[0.9375rem] transition-colors hover:border-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-[var(--control)]",
            shown && "border-[var(--primary)]",
          )}
        >
          {current ? (
            <span className="flex min-w-0 flex-1">
              {current.owner && <span className="hidden min-w-0 shrink-[9] truncate text-[var(--muted)] sm:block">{current.owner}/</span>}
              <span className="min-w-0 truncate font-semibold text-[var(--foreground)]">{current.name}</span>
            </span>
          ) : (
            <span className="min-w-0 flex-1 truncate text-[var(--muted)]">{placeholder}</span>
          )}
          <ChevronDown
            aria-hidden="true"
            size={17}
            className={cn("shrink-0 text-[var(--muted-strong)] transition-transform motion-reduce:transition-none", shown && "rotate-180")}
          />
        </button>

        {shown && (
          <div className="absolute inset-x-0 top-[calc(100%+0.5rem)] z-30 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-pop)]">
            {searchable && (
              <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-4 focus-within:border-[var(--focus)]">
                <Search aria-hidden="true" size={16} className="shrink-0 text-[var(--muted)]" />
                <input
                  ref={search}
                  type="text"
                  role="combobox"
                  aria-label="Search projects"
                  aria-expanded="true"
                  aria-controls={`${id}-list`}
                  aria-activedescendant={activeId}
                  aria-autocomplete="list"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="Search projects"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActive(0);
                  }}
                  onKeyDown={handleListKey}
                  className="h-12 w-full min-w-0 bg-transparent text-base text-[var(--foreground)] outline-none placeholder:text-[var(--muted)] sm:text-[0.9375rem]"
                />
              </div>
            )}
            <ul
              ref={list}
              id={`${id}-list`}
              role="listbox"
              aria-labelledby={`${id}-label`}
              aria-activedescendant={searchable ? undefined : activeId}
              tabIndex={-1}
              onKeyDown={searchable ? undefined : handleListKey}
              className="thin-scroll grid max-h-80 grid-cols-[minmax(0,1fr)] gap-0.5 overflow-y-auto overscroll-contain p-1.5 outline-none empty:hidden"
            >
              {found.map((project, index) => {
                const { owner, name } = split(project);
                const chosen = project === selected;
                return (
                  <li
                    key={project}
                    id={`${id}-${index}`}
                    role="option"
                    aria-selected={chosen}
                    title={project}
                    onClick={() => choose(project)}
                    onPointerMove={() => setActive(index)}
                    className={cn(
                      "flex min-h-[3.25rem] cursor-pointer scroll-my-1.5 items-center gap-3 rounded-[var(--radius-md)] px-3 py-1.5",
                      chosen && "bg-[var(--primary-soft)]",
                      index === active && (chosen ? "ring-1 ring-inset ring-[var(--primary)]" : "bg-[var(--surface-hover)]"),
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[0.9375rem] font-semibold leading-snug text-[var(--foreground)]">{name}</span>
                      {owner && (
                        <span className={cn("block truncate text-[0.8125rem] leading-snug", chosen ? "text-[var(--muted-strong)]" : "text-[var(--muted)]")}>
                          {owner}
                        </span>
                      )}
                    </span>
                    {chosen && <Check aria-hidden="true" size={17} className="shrink-0 text-[var(--primary-strong)]" />}
                  </li>
                );
              })}
            </ul>
            <p role="status" className="break-words px-4 py-5 text-sm text-[var(--muted-strong)] empty:hidden">
              {found.length === 0 && `No project matches “${query.trim()}”`}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
