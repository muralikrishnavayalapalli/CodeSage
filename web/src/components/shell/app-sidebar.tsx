import Link from "next/link";
import { Code2, Database, Gauge, LayoutDashboard, MessageSquare, X, type LucideIcon } from "lucide-react";
import { BackendStatus } from "@/components/dashboard/backend-status";
import type { ConnectionState } from "@/components/dashboard/dashboard-types";
import { IconButton } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { ThemeControl } from "./theme-control";

export type WorkspaceSection = "overview" | "chat";

const navigation: { label: string; href: string; icon: LucideIcon; section?: WorkspaceSection }[] = [
  { label: "Overview", href: "/", icon: LayoutDashboard, section: "overview" },
  { label: "Chat", href: "/chat", icon: MessageSquare, section: "chat" },
  { label: "Projects", href: "/#projects", icon: Database },
  { label: "Response times", href: "/#response-times", icon: Gauge },
];

export function AppSidebar({
  activeSection,
  connection,
  onClose,
  drawer = false,
}: {
  activeSection: WorkspaceSection;
  connection: ConnectionState;
  onClose?: () => void;
  drawer?: boolean;
}) {
  return (
    <aside
      aria-label={drawer ? "Menu" : "Site"}
      className={cn(
        "flex-col border-r border-[var(--nav-line)] bg-[var(--nav)] px-4 py-5 text-[var(--nav-text)] [--focus:var(--nav-mark)]",
        drawer ? "flex h-full w-[270px]" : "sticky top-0 hidden h-dvh xl:flex",
      )}
    >
      <div className="flex items-center justify-between">
        <Link href="/" onClick={onClose} className="flex items-center gap-2.5 rounded-[var(--radius-sm)] px-2 py-1">
          <span className="flex size-9 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-solid)] text-[var(--on-accent)]">
            <Code2 aria-hidden="true" size={17} strokeWidth={2} />
          </span>
          <span className="atlas-display text-lg">CodeSage</span>
        </Link>
        {drawer && (
          <IconButton
            onClick={onClose}
            aria-label="Close menu"
            className="text-[var(--nav-muted)] hover:bg-[var(--nav-hover)] hover:text-[var(--nav-text)]"
          >
            <X aria-hidden="true" size={16} />
          </IconButton>
        )}
      </div>

      <nav aria-label="Main" className="mt-8 grid gap-1">
        {navigation.map(({ label, href, icon: Icon, section }) => {
          const active = section === activeSection;
          return (
            <Link
              key={label}
              href={href}
              aria-current={active ? "page" : undefined}
              onClick={onClose}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-[var(--radius-md)] px-3 text-[0.9375rem] font-medium transition-colors",
                active
                  ? "bg-[var(--accent-solid)] text-[var(--on-accent)]"
                  : "text-[var(--nav-muted)] hover:bg-[var(--nav-hover)] hover:text-[var(--nav-text)]",
              )}
            >
              <Icon aria-hidden="true" size={18} strokeWidth={1.9} />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--nav-line)] py-1 pl-3 pr-1">
        <BackendStatus state={connection} />
        <ThemeControl />
      </div>
    </aside>
  );
}
