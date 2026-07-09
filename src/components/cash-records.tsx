import { ArrowDownRight, ArrowUpRight } from "lucide-react";

import { formatShanghaiDateTime } from "@/lib/date";
import { formatRmb } from "@/lib/money";
import type { CashEntryListItem } from "@/types/app";

type CashRecordsProps = {
  records: CashEntryListItem[];
  compact?: boolean;
  emptyText?: string;
};

export function CashRecords({
  records,
  compact = false,
  emptyText = "暂无流水"
}: CashRecordsProps) {
  if (records.length === 0) {
    return (
      <div className="apple-surface-subtle p-6 text-center text-sm text-slate-500">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-[18px] border border-white/70 bg-white/75 shadow-[0_12px_32px_rgba(15,23,42,0.06)] backdrop-blur-xl">
      <div className="divide-y divide-slate-200/60">
        {records.map((record) => {
          const isIncome = record.direction === "income";
          const Icon = isIncome ? ArrowUpRight : ArrowDownRight;
          return (
            <article
              key={record.id}
              className="grid grid-cols-[auto_1fr_auto] gap-3 px-4 py-3"
            >
              <span
                className={
                  isIncome
                  ? "mt-1 flex size-9 items-center justify-center rounded-2xl bg-cash-50 text-cash-700"
                  : "mt-1 flex size-9 items-center justify-center rounded-2xl bg-red-50 text-red-600"
                }
              >
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">
                  {record.category_name}
                  {record.subcategory ? ` · ${record.subcategory}` : ""}
                </p>
                <p className="mt-1 text-xs font-medium text-slate-500">
                  {formatShanghaiDateTime(record.occurred_at)}
                  {record.plate_number ? ` · 车牌 ${record.plate_number}` : ""}
                </p>
                {!compact && record.notes ? (
                  <p className="mt-1 line-clamp-2 text-sm text-slate-500">
                    {record.notes}
                  </p>
                ) : null}
              </div>
              <p
                className={
                  isIncome
                    ? "text-right text-sm font-semibold text-cash-700"
                    : "text-right text-sm font-semibold text-red-600"
                }
              >
                {isIncome ? "+" : "-"}
                {formatRmb(record.amount)}
              </p>
            </article>
          );
        })}
      </div>
    </div>
  );
}
