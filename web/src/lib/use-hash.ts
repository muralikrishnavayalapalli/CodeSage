import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/** The part after # in the address. A tab kept there survives a reload and works with Back. */
export function useHash(): string {
  return useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => "");
}
