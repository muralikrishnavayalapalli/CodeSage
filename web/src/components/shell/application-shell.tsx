"use client";

import { useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Drawer } from "./drawer";
import { AppSidebar, type WorkspaceSection } from "./app-sidebar";
import type { ConnectionState } from "@/components/dashboard/dashboard-types";
import { IconButton } from "@/components/ui/primitives";
import { toggleSidebar } from "@/lib/sidebar";
import { isWideScreen, useWideScreen } from "@/lib/use-wide-screen";
import { cn } from "@/lib/utils";

/** Stands beside the page on a wide screen and comes from below on a small one. */
export type SidePanel = { label: string; open: boolean; onClose: () => void; content: ReactNode };

export function ApplicationShell({
  children,
  activeSection,
  connection,
  sidePanel,
}: {
  children: (controls: { onOpenNavigation: () => void }) => ReactNode;
  activeSection: WorkspaceSection;
  connection: ConnectionState;
  sidePanel?: SidePanel;
}) {
  const [navigationOpen, setNavigationOpen] = useState(false);
  const wide = useWideScreen();
  const closePanel = sidePanel?.onClose;

  useEffect(() => {
    function handleKey(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        setNavigationOpen(false);
        if (!isWideScreen()) closePanel?.();
      } else if (
        event.key.toLowerCase() === "b" &&
        (event.ctrlKey || event.metaKey) &&
        !event.shiftKey &&
        !event.altKey &&
        !event.repeat
      ) {
        event.preventDefault(); // Firefox would open its bookmarks
        if (isWideScreen()) toggleSidebar();
        else setNavigationOpen((open) => !open);
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [closePanel]);

  const closeNavigation = () => setNavigationOpen(false);

  return (
    <div className="atlas-shell min-h-dvh text-[var(--foreground)]">
      <div
        className={cn(
          "grid min-h-dvh grid-cols-1 transition-[grid-template-columns] duration-200 motion-reduce:transition-none",
          sidePanel?.open
            ? "xl:grid-cols-[var(--sidebar-width)_minmax(0,1fr)_340px]"
            : "xl:grid-cols-[var(--sidebar-width)_minmax(0,1fr)_0px]",
        )}
      >
        <AppSidebar activeSection={activeSection} connection={connection} />

        {children({ onOpenNavigation: () => setNavigationOpen(true) })}

        {sidePanel && wide && (
          <aside
            id="side-panel"
            aria-label={sidePanel.label}
            hidden={!sidePanel.open}
            className="thin-scroll sticky top-0 h-dvh overflow-y-auto border-l border-[var(--border)] bg-[var(--surface)] px-6 py-5"
          >
            <PanelContent {...sidePanel} />
          </aside>
        )}
      </div>

      {navigationOpen && (
        <Drawer onClose={closeNavigation} label="Menu">
          <AppSidebar drawer activeSection={activeSection} connection={connection} onClose={closeNavigation} />
        </Drawer>
      )}

      {sidePanel?.open && !wide && (
        <Drawer onClose={sidePanel.onClose} label={sidePanel.label} side="bottom">
          <div className="max-h-[75dvh] overflow-y-auto rounded-t-[1.25rem] border-t border-[var(--border)] bg-[var(--surface)] px-5 pb-8 pt-4 shadow-[var(--shadow-pop)]">
            <PanelContent {...sidePanel} />
          </div>
        </Drawer>
      )}
    </div>
  );
}

function PanelContent({ label, onClose, content }: SidePanel) {
  return (
    <>
      <div className="mb-5 flex items-center justify-between">
        <h2 className="atlas-display text-lg text-[var(--foreground)]">{label}</h2>
        <IconButton onClick={onClose} aria-label={`Close ${label.toLowerCase()}`} className="-mr-2">
          <X aria-hidden="true" size={18} />
        </IconButton>
      </div>
      {content}
    </>
  );
}
