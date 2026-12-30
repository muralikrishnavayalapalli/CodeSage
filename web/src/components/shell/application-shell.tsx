"use client";

import { useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Drawer, WIDE_SCREEN_PX } from "./drawer";
import { AppSidebar, type WorkspaceSection } from "./app-sidebar";
import type { ConnectionState } from "@/components/dashboard/dashboard-types";
import { IconButton } from "@/components/ui/primitives";
import { toggleSidebar } from "@/lib/sidebar";
import { cn } from "@/lib/utils";

type WorkspaceControls = {
  onOpenNavigation: () => void;
  onOpenInspector: () => void;
};

export function ApplicationShell({
  children,
  activeSection,
  connection,
  inspectorContent,
}: {
  children: (controls: WorkspaceControls) => ReactNode;
  activeSection: WorkspaceSection;
  connection: ConnectionState;
  inspectorContent?: ReactNode;
}) {
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);

  useEffect(() => {
    function handleKey(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        setNavigationOpen(false);
        setInspectorOpen(false);
      } else if (
        event.key.toLowerCase() === "b" &&
        (event.ctrlKey || event.metaKey) &&
        !event.shiftKey &&
        !event.altKey &&
        !event.repeat
      ) {
        event.preventDefault(); // Firefox would open its bookmarks
        const wide = window.matchMedia?.(`(min-width: ${WIDE_SCREEN_PX}px)`).matches ?? true;
        if (wide) toggleSidebar();
        else setNavigationOpen((open) => !open);
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  const onOpenNavigation = () => setNavigationOpen(true);
  const onOpenInspector = () => setInspectorOpen(true);

  const closeNavigation = () => setNavigationOpen(false);

  return (
    <div className="atlas-shell min-h-dvh text-[var(--foreground)]">
      <div
        className={cn(
          "grid min-h-dvh grid-cols-1 transition-[grid-template-columns] duration-200 motion-reduce:transition-none",
          inspectorContent
            ? "xl:grid-cols-[var(--sidebar-width)_minmax(0,1fr)_300px]"
            : "xl:grid-cols-[var(--sidebar-width)_minmax(0,1fr)]",
        )}
      >
        <AppSidebar activeSection={activeSection} connection={connection} />

        {children({ onOpenNavigation, onOpenInspector })}

        {inspectorContent && (
          <aside
            aria-label="Sources"
            className="sticky top-0 hidden h-dvh overflow-y-auto border-l border-[var(--border)] bg-[var(--surface)] px-5 py-7 xl:block"
          >
            {inspectorContent}
          </aside>
        )}
      </div>

      {navigationOpen && (
        <Drawer onClose={closeNavigation} label="Menu">
          <AppSidebar drawer activeSection={activeSection} connection={connection} onClose={closeNavigation} />
        </Drawer>
      )}

      {inspectorOpen && inspectorContent && (
        <Drawer onClose={() => setInspectorOpen(false)} label="Sources" side="right">
          <div className="h-full w-[300px] overflow-y-auto border-l border-[var(--border-strong)] bg-[var(--surface)] px-5 py-4">
            <div className="flex justify-end">
              <IconButton onClick={() => setInspectorOpen(false)} aria-label="Close sources">
                <X aria-hidden="true" size={16} />
              </IconButton>
            </div>
            {inspectorContent}
          </div>
        </Drawer>
      )}
    </div>
  );
}
