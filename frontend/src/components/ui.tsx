import React from "react";

/**
 * Shared minimal light UI primitives — enforces 100% consistent styling across all 7 pages.
 * Palette:
 *   - Neutral canvas/cards: bg-neutral-50 / bg-white / border-neutral-200 / text-neutral-900
 *   - Primary:   Blue (#2563eb / blue-600)
 *   - Secondary: Emerald (#059669 / emerald-600)
 */

export const INPUT_CLS =
  "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/10 focus:outline-none transition-colors";

export const BTN_PRIMARY =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 px-3.5 py-2 text-xs font-medium text-white transition-colors cursor-pointer";

export const BTN_SECONDARY =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 disabled:opacity-40 px-3.5 py-2 text-xs font-medium text-neutral-700 transition-colors cursor-pointer";

export function PageHeader({
  moduleNum,
  title,
  subtitle,
  actions,
}: {
  moduleNum?: string;
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-neutral-200">
      <div className="space-y-1">
        {moduleNum && (
          <p className="text-[11px] font-mono font-medium uppercase tracking-wider text-neutral-500">
            Module {moduleNum}
          </p>
        )}
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
          {title}
        </h1>
        <p className="text-sm text-neutral-600 max-w-2xl">{subtitle}</p>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-neutral-200 bg-white p-5 ${className}`}
    >
      {children}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  sub,
  tone = "neutral",
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "neutral" | "primary" | "secondary";
}) {
  const valColor =
    tone === "primary"
      ? "text-blue-600"
      : tone === "secondary"
      ? "text-emerald-600"
      : "text-neutral-900";
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-4">
      <p className="text-xs font-medium text-neutral-500">{label}</p>
      <p className={`text-2xl font-semibold font-mono tracking-tight mt-1.5 ${valColor} truncate`}>
        {value}
      </p>
      {sub && <p className="text-[11px] text-neutral-500 mt-1 truncate">{sub}</p>}
    </div>
  );
}

export function Badge({
  children,
  variant = "neutral",
}: {
  children: React.ReactNode;
  variant?: "neutral" | "primary" | "secondary" | "dashed";
}) {
  const styles: Record<string, string> = {
    neutral: "bg-neutral-100 text-neutral-700 border-neutral-200",
    primary: "bg-blue-50 text-blue-700 border-blue-200",
    secondary: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dashed: "bg-white text-neutral-600 border-neutral-300 border-dashed",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${styles[variant]}`}
    >
      {children}
    </span>
  );
}
