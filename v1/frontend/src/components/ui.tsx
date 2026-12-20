/** Small, dependency-free UI primitives shared across the app. */

import { type ReactNode, type ButtonHTMLAttributes, type SelectHTMLAttributes, useEffect } from "react";
import type { Toast } from "../types";

/* ----------------------------------------------------------------- Button */

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    "bg-flame-600 hover:bg-flame-500 text-white shadow-[0_1px_0_0_rgba(255,255,255,0.15)_inset] border-flame-500/40",
  secondary: "bg-ink-800 hover:bg-ink-700 text-zinc-200 border-ink-600",
  danger: "bg-red-900/70 hover:bg-red-800 text-red-100 border-red-700/60",
  ghost: "bg-transparent hover:bg-ink-800 text-zinc-300 border-transparent",
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: "text-xs px-2.5 py-1.5 gap-1.5",
  md: "text-sm px-3.5 py-2 gap-2",
  lg: "text-sm px-5 py-2.5 gap-2 font-semibold",
};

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
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex items-center justify-center rounded-lg border font-medium transition-colors duration-100 disabled:cursor-not-allowed disabled:opacity-50 ${buttonVariants[variant]} ${buttonSizes[size]} ${className}`}
    >
      {loading ? <Spinner className="mr-0" /> : null}
      {children}
    </button>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <svg
      className={`h-4 w-4 animate-spin text-current ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        className="opacity-90"
        fill="currentColor"
        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
      />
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
      {label ? <span className="mb-1.5 block text-xs font-medium text-zinc-400">{label}</span> : null}
      <select
        {...rest}
        className="w-full appearance-none rounded-lg border border-ink-600 bg-ink-850 px-3 py-2 text-sm text-zinc-200 transition-colors hover:border-ink-500 focus:border-flame-500 focus:outline-none"
      >
        {children}
      </select>
      {hint ? <span className="mt-1 block text-[11px] leading-4 text-zinc-500">{hint}</span> : null}
    </label>
  );
}

/* ------------------------------------------------------------------ Badge */

export function Badge({
  tone = "neutral",
  children,
  className = "",
}: {
  tone?: "neutral" | "flame" | "green" | "red" | "amber";
  children: ReactNode;
  className?: string;
}) {
  const tones: Record<string, string> = {
    neutral: "bg-ink-800 border-ink-600 text-zinc-400",
    flame: "bg-flame-500/10 border-flame-500/30 text-flame-400",
    green: "bg-emerald-500/10 border-emerald-500/30 text-emerald-400",
    red: "bg-red-500/10 border-red-500/30 text-red-400",
    amber: "bg-amber-500/10 border-amber-500/30 text-amber-400",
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
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-xl border border-ink-700 bg-ink-900 shadow-lg shadow-black/30 ${className}`}>
      {title !== undefined && (
        <header className="flex items-center justify-between gap-3 border-b border-ink-700 px-4 py-3">
          <h2 className="text-xs font-semibold tracking-wide text-zinc-400 uppercase">{title}</h2>
          {actions}
        </header>
      )}
      <div className="p-4">{children}</div>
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-xl rounded-2xl border border-ink-600 bg-ink-900 shadow-2xl">
        <header className="flex items-center justify-between border-b border-ink-700 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-zinc-100">{title}</h3>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-zinc-500 transition-colors hover:bg-ink-800 hover:text-zinc-200"
            aria-label="Close"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>
        </header>
        <div className="max-h-[70vh] overflow-y-auto px-5 py-4">{children}</div>
        {footer ? <footer className="flex justify-end gap-2 border-t border-ink-700 px-5 py-3.5">{footer}</footer> : null}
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
    success: "border-emerald-600/50 bg-emerald-950/90 text-emerald-100",
    error: "border-red-600/50 bg-red-950/90 text-red-100",
    info: "border-ink-600 bg-ink-850/95 text-zinc-200",
  };

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-80 flex-col gap-2">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto animate-toast-in rounded-lg border px-3.5 py-2.5 text-sm shadow-xl backdrop-blur ${tones[toast.kind]}`}
          onClick={() => dismiss(toast.id)}
          role="status"
        >
          {toast.message}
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
    wave: (
      <path
        d="M3 12h2l1.5-4 2.5 8 2.5-11 2.5 9 1.5-2H21"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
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
    sparkle: (
      <path
        d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"
        strokeLinejoin="round"
      />
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4l3 2" strokeLinecap="round" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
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
