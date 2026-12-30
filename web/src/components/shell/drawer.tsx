"use client";

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";

type Side = "left" | "right" | "center";
const places: Record<Side, string> = {
  left: "mr-auto max-w-[85vw]",
  right: "ml-auto max-w-[85vw]",
  center: "m-auto max-h-full w-full max-w-[40rem] overflow-y-auto p-4 sm:p-14",
};

/** From this width on, the sidebar and the sources stand beside the page (xl in Tailwind). */
export const WIDE_SCREEN_PX = 1280;

export function Drawer({
  children,
  onClose,
  label,
  side = "left",
}: {
  children: ReactNode;
  onClose: () => void;
  label: string;
  /** Center is a dialog and stays open on wide screens. */
  side?: Side;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const before = document.activeElement;
    const overflow = document.body.style.overflow;
    const inside = panel.current;
    (inside?.querySelector<HTMLElement>("[data-autofocus]") ?? inside?.querySelector<HTMLElement>("button"))?.focus();
    document.body.style.overflow = "hidden"; // the page behind must not scroll

    const closeIfWide = () => {
      if (side !== "center" && window.innerWidth >= WIDE_SCREEN_PX) close.current();
    };
    window.addEventListener("resize", closeIfWide);
    return () => {
      window.removeEventListener("resize", closeIfWide);
      document.body.style.overflow = overflow;
      if (before instanceof HTMLElement) before.focus();
    };
  }, [side]);

  function keepFocusInside(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key !== "Tab") return;
    const items = Array.from(panel.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input:not([disabled])") ?? []);
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  return (
    <div
      role="dialog"
      aria-label={label}
      aria-modal="true"
      className="fixed inset-0 z-50 flex bg-[var(--scrim)]"
      onKeyDown={keepFocusInside}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div ref={panel} className={places[side]}>
        {children}
      </div>
    </div>
  );
}
