import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/ui";

type MetricCardProps = {
  label: string;
  value: string;
  hint?: string;
  icon?: LucideIcon;
  tone?: "default" | "green" | "amber" | "red";
};

const toneClass = {
  default: "bg-slate-100/80 text-slate-700",
  green: "bg-cash-50 text-cash-700",
  amber: "bg-amber-50 text-amber-700",
  red: "bg-red-50 text-red-700"
};

export function MetricCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default"
}: MetricCardProps) {
  return (
    <section className="apple-surface-subtle p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-normal text-ink">{value}</p>
        </div>
        {Icon ? (
          <span
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-2xl",
              toneClass[tone]
            )}
          >
            <Icon className="size-5" aria-hidden="true" />
          </span>
        ) : null}
      </div>
      {hint ? <p className="mt-3 text-sm leading-5 text-slate-500">{hint}</p> : null}
    </section>
  );
}
