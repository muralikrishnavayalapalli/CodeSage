"use client";

import Link from "next/link";
import {
  Code2,
  Database,
  Gauge,
  LayoutDashboard,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  type LucideIcon,
} from "lucide-react";
import { BackendStatus } from "@/components/dashboard/backend-status";
import type { ConnectionState } from "@/components/dashboard/dashboard-types";
import { IconButton } from "@/components/ui/primitives";
import { toggleSidebar, useSidebar } from "@/lib/sidebar";
import { cn } from "@/lib/utils";
import { ThemeControl } from "./theme-control";

export type WorkspaceSection = "overview" | "chat";

const navigation: { label: string; href: string; icon: LucideIcon; section?: WorkspaceSection }[] = [
  { label: "Overview", href: "/", icon: LayoutDashboard, section: "overview" },
  { label: "Chat", href: "/chat", icon: MessageSquare, section: "chat" },
  { label: "Projects", href: "/#projects", icon: Database },
  { label: "Response times", href: "/#response-times", icon: Gauge },
];

/** In the closed sidebar, a name becomes a small tooltip beside its icon. Screen readers always get it. */
const TOOLTIP =
  "sidebar-closed:pointer-events-none sidebar-closed:absolute sidebar-closed:left-full sidebar-closed:top-1/2 sidebar-closed:ml-3 sidebar-closed:-translate-y-1/2 sidebar-closed:whitespace-nowrap sidebar-closed:rounded-[var(--radius-sm)] sidebar-closed:bg-[var(--foreground)] sidebar-closed:px-2.5 sidebar-closed:py-1.5 sidebar-closed:text-xs sidebar-closed:font-medium sidebar-closed:text-[var(--background)] sidebar-closed:opacity-0 sidebar-closed:group-hover:opacity-100 sidebar-closed:group-focus-visible:opacity-100";

export function AppSidebar({
  activeSection,
  connection,
  off,
  onClose,
  drawer = false,
}: {
  activeSection: WorkspaceSection;
  connection: ConnectionState;
  /** The app is switched off, so the overview has no projects or times to link to. */
  off: boolean;
  onClose?: () => void;
  drawer?: boolean;
}) {
  const state = useSidebar();
  const links = navigation.filter(({ section }) => section || !off);
  const toggleLabel = state === "open" ? "Close sidebar" : "Open sidebar";
  const ToggleIcon = state === "open" ? PanelLeftClose : PanelLeftOpen;

  return (
    <aside
      aria-label={drawer ? "Menu" : "Site"}
      className={cn(
        "flex-col border-r border-[var(--border)] bg-[var(--sidebar)] py-5",
        drawer
          ? "flex h-full w-[270px] max-w-full overflow-y-auto px-4"
          : "sticky top-0 z-20 hidden h-dvh px-4 sidebar-closed:px-3 xl:flex",
      )}
    >
      <div
        className={cn(
          "flex items-center justify-between",
          !drawer && "sidebar-closed:flex-col sidebar-closed:gap-3",
        )}
      >
        <Link
          href="/"
          aria-label="CodeSage"
          onClick={onClose}
          className="flex items-center gap-2.5 rounded-[var(--radius-sm)] py-1"
        >
          <span className="flex size-9 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-solid)] text-[var(--on-accent)]">
            <Code2 aria-hidden="true" size={17} strokeWidth={2} />
          </span>
          <span className={cn("atlas-display text-lg text-[var(--foreground)]", !drawer && "sidebar-closed:hidden")}>
            CodeSage
          </span>
        </Link>
        {drawer ? (
          <IconButton onClick={onClose} aria-label="Close menu">
            <X aria-hidden="true" size={18} />
          </IconButton>
        ) : (
          <IconButton onClick={toggleSidebar} aria-label={toggleLabel} title={`${toggleLabel} (Ctrl+B)`}>
            <ToggleIcon aria-hidden="true" size={18} />
          </IconButton>
        )}
      </div>

      <nav aria-label="Main" className={cn("mt-7 grid gap-1", !drawer && "sidebar-closed:mt-5")}>
        {links.map(({ label, href, icon: Icon, section }) => {
          const active = section === activeSection;
          return (
            <Link
              key={label}
              href={href}
              aria-current={active ? "page" : undefined}
              onClick={onClose}
              className={cn(
                "group relative flex min-h-11 items-center gap-3 rounded-[var(--radius-md)] px-3 text-[0.9375rem] transition-colors",
                !drawer && "sidebar-closed:justify-center sidebar-closed:px-0",
                active
                  ? "bg-[var(--primary-soft)] font-semibold text-[var(--primary-strong)]"
                  : "font-medium text-[var(--muted-strong)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--foreground)]",
              )}
            >
              <Icon aria-hidden="true" size={18} strokeWidth={1.9} className="shrink-0" />
              <span className={cn(!drawer && TOOLTIP)}>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div
        className={cn(
          "mt-auto flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3 pl-3",
          !drawer && "sidebar-closed:flex-col-reverse sidebar-closed:pl-0",
        )}
      >
        <BackendStatus state={connection} labelClassName={drawer ? undefined : TOOLTIP} />
        <ThemeControl />
      </div>
    </aside>
  );
}
