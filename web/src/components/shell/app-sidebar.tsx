import Link from "next/link";
import { Code2, X } from "lucide-react";
import { BackendStatus } from "@/components/dashboard/backend-status";
import type { ConnectionState } from "@/components/dashboard/dashboard-types";
import { IconButton } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { ThemeControl } from "./theme-control";

export type WorkspaceSection = "overview" | "chat";

const navigation: { label: string; href: string; section?: WorkspaceSection }[] = [
  { label: "Overview", href: "/", section: "overview" },
  { label: "Chat", href: "/chat", section: "chat" },
  { label: "Projects", href: "/#projects" },
  { label: "Response times", href: "/#response-times" },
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
        "flex-col border-r border-[var(--border-strong)] px-4 py-5",
        drawer ? "flex h-full w-[270px] bg-[var(--surface)]" : "sticky top-0 hidden h-dvh xl:flex",
      )}
    >
      <div className="flex items-center justify-between">
        <Link href="/" onClick={onClose} className="flex items-center gap-2.5 rounded-[var(--radius-sm)] px-2 py-1">
          <span className="flex size-8 items-center justify-center rounded-[var(--radius-md)] bg-[var(--primary)] text-[var(--on-primary)]">
            <Code2 aria-hidden="true" size={17} strokeWidth={2} />
          </span>
          <span className="atlas-display text-lg font-semibold text-[var(--foreground)]">CodeSage</span>
        </Link>
        {drawer && (
          <IconButton onClick={onClose} aria-label="Close menu">
            <X aria-hidden="true" size={16} />
          </IconButton>
        )}
      </div>

      <nav aria-label="Main" className="mt-8 grid gap-0.5">
        {navigation.map(({ label, href, section }) => {
          const active = section === activeSection;
          return (
            <Link
              key={label}
              href={href}
              aria-current={active ? "page" : undefined}
              onClick={onClose}
              className={cn(
                "flex min-h-10 items-center rounded-[var(--radius-md)] px-3 text-sm transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]",
                active ? "bg-[var(--surface-hover)] font-semibold text-[var(--foreground)]" : "text-[var(--muted-strong)]",
              )}
            >
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto flex items-center justify-between gap-2 pl-3">
        <BackendStatus state={connection} />
        <ThemeControl />
      </div>
    </aside>
  );
}
