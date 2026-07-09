import { ReceiptText } from "lucide-react";

import { SubmitButton } from "@/components/submit-button";
import { recordExpenseAction } from "@/server/actions";

type ExpensePanelProps = {
  next?: string;
};

const expenseCategories = [
  { code: "wages", label: "工资支出" },
  { code: "device_purchase", label: "设备采购" },
  { code: "device_repair", label: "设备维修" },
  { code: "operation_other", label: "其他经营支出" },
  { code: "family_expense", label: "家庭开销" }
];

export function ExpensePanel({ next = "/" }: ExpensePanelProps) {
  return (
    <section className="apple-surface p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">支出</h2>
          <p className="mt-1 text-sm text-slate-500">记录支出</p>
        </div>
        <span className="flex size-10 items-center justify-center rounded-2xl bg-red-50 text-red-600">
          <ReceiptText className="size-5" aria-hidden="true" />
        </span>
      </div>

      <form action={recordExpenseAction} className="space-y-3">
        <input type="hidden" name="next" value={next} />
        <label className="block">
          <span className="text-sm font-medium text-slate-700">支出分类</span>
          <select
            name="category_code"
            className="apple-control mt-2 min-h-12 w-full px-3 text-base"
            defaultValue="operation_other"
          >
            {expenseCategories.map((category) => (
              <option key={category.code} value={category.code}>
                {category.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-sm font-medium text-slate-700">金额</span>
          <input
            name="amount"
            inputMode="decimal"
            placeholder="例如 500"
            className="apple-control mt-2 min-h-12 w-full px-3 text-base"
            required
          />
        </label>

        <label className="block">
          <span className="text-sm font-medium text-slate-700">备注</span>
          <textarea
            name="notes"
            rows={3}
            placeholder="可选"
            className="apple-control mt-2 w-full px-3 py-3 text-base"
          />
        </label>

        <SubmitButton
          pendingText="正在记录"
          className="w-full rounded-[18px] bg-ink text-white shadow-[0_16px_34px_rgba(29,29,31,0.16)] hover:bg-slate-800"
        >
          记录支出
        </SubmitButton>
      </form>
    </section>
  );
}
