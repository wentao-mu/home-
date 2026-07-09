import { CarFront } from "lucide-react";

type DetectionFeeSummaryProps = {
  fees: Array<{
    amount: number;
    count: number;
    label?: string;
  }>;
};

export function DetectionFeeSummary({ fees }: DetectionFeeSummaryProps) {
  const leftColumn = fees.filter((fee) => fee.amount > 350);
  const rightColumn = fees.filter((fee) => fee.amount <= 350);

  const renderFee = (fee: DetectionFeeSummaryProps["fees"][number]) => (
    <p
      key={fee.amount}
      className="flex items-center justify-between gap-4 rounded-2xl bg-white/70 px-3 py-2 text-sm font-semibold text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
    >
      <span>{fee.label ?? `${fee.amount}元`}</span>
      <span className="text-cash-700">{fee.count} 辆</span>
    </p>
  );

  return (
    <section className="apple-surface-subtle p-4 md:col-span-2">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">今日检测</p>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-slate-100/80 text-slate-700">
          <CarFront className="size-5" aria-hidden="true" />
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="grid content-start gap-2">{leftColumn.map(renderFee)}</div>
        <div className="grid content-start gap-2">{rightColumn.map(renderFee)}</div>
      </div>
    </section>
  );
}
