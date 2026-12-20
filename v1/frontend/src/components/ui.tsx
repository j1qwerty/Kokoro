/** Dependency-free UI primitives — ivory & champagne gold system. */

import { type ReactNode, type ButtonHTMLAttributes, type SelectHTMLAttributes, useEffect } from "react";
import type { Toast } from "../types";

/* ----------------------------------------------------------------- Button */

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}) {
  const variants: Record<ButtonVariant, string> = {
    primary: "btn-gold font-semibold",
    secondary:
      "bg-surface border border-line text-ink hover:border-line2 hover:bg-surface2",
    danger: "border border-danger/30 bg-danger/8 text-danger hover:bg-danger/12",
    ghost: "border border-transparent bg-transparent text-muted hover:bg-surface2 hover:text-ink",
  };
  const sizes: Record<ButtonSize, string> = {
    sm: "text-xs px-2.5 py-1.5 gap-1.5 rounded-[10px]",
    md: "text-sm px-3.5 py-2 gap-2 rounded-xl",
    lg: "text-sm px-5 py-2.5 gap-2 rounded-xl",
  };
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex items-center justify-center border font-medium transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      style={{ transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)", ...rest.style }}
    >
      {loading ? <Spinner className="mr-0" /> : null}
      {children}
    </button>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <svg className={`h-4 w-4 animate-spin text-current ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
    </svg>
  );
}

/* ----------------------------------------------------------------- Select */

export function Select({
  label,
  hint,
  className = "",
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { label?: string; hint?: string }) {
  return (
    <label className={`block ${className}`}>
      {label ? (
        <span className="mb-1.5 block text-[11px] font-medium tracking-[0.14em] text-muted uppercase">{label}</span>
      ) : null}
      <div className="relative">
        <select
          {...rest}
          className="w-full cursor-pointer appearance-none rounded-xl border border-line bg-surface px-3 py-2 pr-8 text-sm text-ink transition-colors duration-200 hover:border-line2 focus:border-gold focus:outline-none"
        >
          {children}
        </select>
        <svg
          viewBox="0 0 24 24"
          className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-dim"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      {hint ? <span className="mt-1 block text-[11px] leading-4 text-dim">{hint}</span> : null}
    </label>
  );
}

/* ------------------------------------------------------------------ Badge */

export function Badge({
  tone = "neutral",
  children,
  className = "",
}: {
  tone?: "neutral" | "gold" | "live" | "danger" | "amber";
  children: ReactNode;
  className?: string;
}) {
  const tones: Record<string, string> = {
    neutral: "bg-surface2 border-line text-muted",
    gold: "border-gold/30 bg-gold/8 text-golddeep",
    live: "border-live/25 bg-live/8 text-live",
    danger: "border-danger/25 bg-danger/8 text-danger",
    amber: "border-gold/35 bg-goldsoft/40 text-golddeep",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ Panel */

export function Panel({
  title,
  actions,
  children,
  className = "",
  bodyClassName = "",
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      className={`rounded-[22px] border border-line bg-surface shadow-[var(--shadow-sm)] ${className}`}
    >
      {title !== undefined && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <span className="label-caps">{title}</span>
          {actions}
        </header>
      )}
      <div className={`p-5 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------------ Modal */

export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1d1a17]/45 p-4 backdrop-blur-[6px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="animate-rise w-full max-w-xl rounded-[22px] border border-line bg-surface shadow-[var(--shadow-lg)]"
      >
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h3 className="font-serif text-xl leading-none text-ink">{title}</h3>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-dim transition-colors hover:bg-surface2 hover:text-ink"
            aria-label="Close"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>
        </header>
        <div className="max-h-[70vh] overflow-y-auto px-5 py-4">{children}</div>
        {footer ? (
          <footer className="flex justify-end gap-2 border-t border-line px-5 py-4">{footer}</footer>
        ) : null}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- Toasts */

export function Toaster({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: number) => void }) {
  useEffect(() => {
    const timers = toasts.map((toast) => setTimeout(() => dismiss(toast.id), 5200));
    return () => timers.forEach(clearTimeout);
  }, [toasts, dismiss]);

  const tones: Record<Toast["kind"], string> = {
    success: "border-live/35 bg-surface text-ink",
    error: "border-danger/35 bg-surface text-ink",
    info: "border-gold/35 bg-surface text-ink",
  };
  const dots: Record<Toast["kind"], string> = {
    success: "bg-live",
    error: "bg-danger",
    info: "bg-gold",
  };

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 lg:bottom-6">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto animate-toast-in flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm shadow-[var(--shadow)] ${tones[toast.kind]}`}
          onClick={() => dismiss(toast.id)}
          role="status"
        >
          <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${dots[toast.kind]}`} />
          <span className="text-muted">{toast.message}</span>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ Icons */

export function Icon({ name, className = "h-4 w-4" }: { name: string; className?: string }) {
  const paths: Record<string, ReactNode> = {
    play: <path d="M8 5.14v13.72L19 12 8 5.14z" fill="currentColor" stroke="none" />,
    pause: (
      <>
        <path d="M7 5h3.5v14H7z" fill="currentColor" stroke="none" />
        <path d="M13.5 5H17v14h-3.5z" fill="currentColor" stroke="none" />
      </>
    ),
    download: (
      <>
        <path d="M12 3v12" strokeLinecap="round" />
        <path d="M7 10l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M5 19h14" strokeLinecap="round" />
      </>
    ),
    wave: <path d="M3 12h2l1.5-4 2.5 8 2.5-11 2.5 9 1.5-2H21" strokeLinecap="round" strokeLinejoin="round" />,
    trash: (
      <>
        <path d="M4 7h16" strokeLinecap="round" />
        <path d="M9 7V5h6v2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M6 7l1 13h10l1-13" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6" />
        <path d="M15.5 15.5L20 20" strokeLinecap="round" />
      </>
    ),
    sparkle: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" strokeLinejoin="round" />,
    clock: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4l3 2" strokeLinecap="round" />
      </>
    ),
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" strokeLinecap="round" />
      </>
    ),
    moon: <path d="M21 13A8.5 8.5 0 0111 3a7 7 0 106 10 7 7 0 014 0z" strokeLinejoin="round" />,
    book: (
      <>
        <path d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5z" strokeLinejoin="round" />
        <path d="M20 18v3H6.5A2.5 2.5 0 014 18.5" strokeLinejoin="round" />
      </>
    ),
    tuning: (
      <>
        <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" strokeLinecap="round" />
        <circle cx="16" cy="6" r="2" />
        <circle cx="10" cy="12" r="2" />
        <circle cx="18" cy="18" r="2" />
      </>
    ),
    refresh: (
      <>
        <path d="M20 11a8 8 0 10-2.3 5.7" strokeLinecap="round" />
        <path d="M20 5v6h-6" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      {paths[name] ?? null}
    </svg>
  );
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}
