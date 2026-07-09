import { CircleDollarSign } from "lucide-react";

import { formatCompactRmb, formatRmb } from "@/lib/money";
import type { HomeSnapshot } from "@/types/app";

type BalanceHeroProps = {
  snapshot: HomeSnapshot;
};

export function BalanceHero({ snapshot }: BalanceHeroProps) {
  return (
    <section
      className="overflow-hidden rounded-[24px] border border-white/60 bg-ink p-4 text-white shadow-[0_24px_70px_rgba(29,29,31,0.22)] sm:p-6"
      aria-label="理论现金总金额"
    >
      <div className="flex items-start justify-between gap-4">
        <h1 className="text-5xl font-semibold tracking-normal sm:text-6xl">
          {formatCompactRmb(snapshot.current_balance)}
        </h1>
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]">
          <CircleDollarSign className="size-7" aria-hidden="true" />
        </span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:mt-5 sm:grid-cols-4 sm:gap-3">
        <div className="rounded-2xl bg-white/10 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
          <p className="text-xs font-medium text-white/60">今日收入</p>
          <p className="mt-1 text-lg font-semibold">{formatRmb(snapshot.today_income)}</p>
        </div>
        <div className="rounded-2xl bg-white/10 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
          <p className="text-xs font-medium text-white/60">今日支出</p>
          <p className="mt-1 text-lg font-semibold">{formatRmb(snapshot.today_expense)}</p>
        </div>
        <div className="rounded-2xl bg-white/10 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
          <p className="text-xs font-medium text-white/60">今日检测</p>
          <p className="mt-1 text-lg font-semibold">{snapshot.today_inspections} 辆</p>
        </div>
        <div className="rounded-2xl bg-white/10 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
          <p className="text-xs font-medium text-white/60">今日净收支</p>
          <p className="mt-1 text-lg font-semibold">
            {formatRmb(snapshot.today_net)}
          </p>
        </div>
      </div>
    </section>
  );
}
