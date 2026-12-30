import { useSyncExternalStore } from "react";

/** From this width on, the sidebar and the sources stand beside the page (xl in Tailwind). */
export const WIDE_SCREEN_PX = 1280;
const QUERY = `(min-width: ${WIDE_SCREEN_PX}px)`;

export function isWideScreen(): boolean {
  return window.matchMedia?.(QUERY).matches ?? true;
}

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia?.(QUERY);
  query?.addEventListener("change", onChange);
  return () => query?.removeEventListener("change", onChange);
}

export function useWideScreen(): boolean {
  return useSyncExternalStore(subscribe, isWideScreen, () => true);
}
