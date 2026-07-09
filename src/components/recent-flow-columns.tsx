import { ArrowDownRight, ArrowUpRight } from "lucide-react";

import { CashRecords } from "@/components/cash-records";
import type { CashEntryListItem } from "@/types/app";

type RecentRecordPanelProps = {
  title: string;
  records: CashEntryListItem[];
  direction: "income" | "expense";
  emptyText: string;
};

function RecentRecordPanel({
  title,
  records,
  direction,
  emptyText
}: RecentRecordPanelProps) {
  const isIncome = direction === "income";
  const Icon = isIncome ? ArrowUpRight : ArrowDownRight;

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-ink">{title}</h2>
      </div>

      <div className="min-w-0 space-y-3">
        <div
          className={
            isIncome
              ? "flex min-h-11 items-center justify-between gap-3 rounded-[18px] border border-cash-100/80 bg-cash-50/80 px-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
              : "flex min-h-11 items-center justify-between gap-3 rounded-[18px] border border-red-100/80 bg-red-50/80 px-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
          }
        >
          <div className="flex min-w-0 items-center gap-2">
            <Icon
              className={
                isIncome
                  ? "size-4 shrink-0 text-cash-700"
                  : "size-4 shrink-0 text-red-600"
              }
              aria-hidden="true"
            />
            <p
              className={
                isIncome
                  ? "truncate text-sm font-semibold text-cash-800"
                  : "truncate text-sm font-semibold text-red-700"
              }
            >
              {isIncome ? "收入" : "支出"}
            </p>
          </div>
          <p
            className={
              isIncome
                ? "shrink-0 text-xs font-semibold text-cash-700"
                : "shrink-0 text-xs font-semibold text-red-600"
            }
          >
            {records.length} 条
          </p>
        </div>
        <CashRecords records={records} compact emptyText={emptyText} />
      </div>
    </section>
  );
}

export function RecentIncomeRecords({ records }: { records: CashEntryListItem[] }) {
  return (
    <RecentRecordPanel
      title="最近收入"
      records={records}
      direction="income"
      emptyText="暂无收入"
    />
  );
}

export function RecentExpenseRecords({ records }: { records: CashEntryListItem[] }) {
  return (
    <RecentRecordPanel
      title="最近支出"
      records={records}
      direction="expense"
      emptyText="暂无支出"
    />
  );
}
