import { useSyncExternalStore } from "react";

export type SidebarState = "open" | "closed";

const KEY = "codesage-sidebar"; // layout.tsx reads the same key before the first paint
const CHANGED = "codesage-sidebar-change";

function read(): SidebarState {
  return document.documentElement.dataset.sidebar === "closed" ? "closed" : "open";
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGED, onChange);
  return () => window.removeEventListener(CHANGED, onChange);
}

export function useSidebar(): SidebarState {
  return useSyncExternalStore(subscribe, read, () => "open");
}

/** Only the attribute changes and CSS does the rest, so the page itself is not built again. */
export function toggleSidebar(): void {
  const next: SidebarState = read() === "open" ? "closed" : "open";
  document.documentElement.dataset.sidebar = next;
  try {
    window.localStorage.setItem(KEY, next);
  } catch {
    // Saving is blocked, for example in a private window. It still works until the page is closed.
  }
  window.dispatchEvent(new Event(CHANGED));
}
