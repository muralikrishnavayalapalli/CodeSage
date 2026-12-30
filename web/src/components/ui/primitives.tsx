import type { LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "quiet";
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant };

const variants: Record<Variant, string> = {
  primary:
    "border-transparent bg-[var(--accent-solid)] font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)]",
  quiet:
    "border-[var(--border-strong)] bg-[var(--surface)] font-medium text-[var(--foreground)] hover:border-[var(--control)] hover:bg-[var(--surface-hover)]",
};

/** The look of a button, also for links that act like one. */
export function buttonClass(variant: Variant = "quiet", className?: string): string {
  return cn(
    "inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-md)] border px-4 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50",
    variants[variant],
    className,
  );
}

export function Button({ className, variant, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}

export function IconButton({ className, type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] text-[var(--muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export function Surface({
  className,
  children,
  as: Element = "div",
  ...props
}: HTMLAttributes<HTMLDivElement> & { as?: "div" | "section" }) {
  return (
    <Element
      className={cn(
        "rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow)]",
        className,
      )}
      {...props}
    >
      {children}
    </Element>
  );
}

export function IconTile({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--primary-soft)] text-[var(--primary-strong)]",
        className,
      )}
    >
      <Icon size={18} strokeWidth={2} />
    </span>
  );
}

/** Every card starts the same way, so that all titles and lines are on one grid. */
export function CardHeader({
  icon,
  title,
  text,
  id,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  id: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3.5 border-b border-[var(--border)] px-5 py-4 sm:px-6">
      <IconTile icon={icon} />
      <div className="min-w-0 flex-1">
        <h2 id={id} className="atlas-display text-lg leading-tight text-[var(--foreground)]">
          {title}
        </h2>
        <p className="mt-0.5 text-sm leading-snug text-[var(--muted)]">{text}</p>
      </div>
      {action}
    </div>
  );
}
