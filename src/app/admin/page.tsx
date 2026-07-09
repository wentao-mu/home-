import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CarFront,
  HomeIcon,
  Wallet
} from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { CashRecords } from "@/components/cash-records";
import { MetricCard } from "@/components/metric-card";
import { StatusMessage } from "@/components/status-message";
import { formatRmb } from "@/lib/money";
import { getAdminSnapshot, requireAuth } from "@/server/queries";

type AdminPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminPage({ searchParams }: AdminPageProps) {
  const params = searchParams ? await searchParams : {};
  const { supabase, profile } = await requireAuth();
  const snapshot = await getAdminSnapshot(supabase);

  return (
    <AppShell profile={profile}>
      <main className="space-y-5">
        <StatusMessage status={params.status} message={params.message} />

        {profile.role !== "admin" ? (
          <section className="rounded-2xl border border-amber-200/80 bg-amber-50/80 p-5 text-sm font-medium text-amber-900 shadow-sm">
            只有管理员可以查看后台。
          </section>
        ) : (
          <>
            <section className="apple-surface p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500">管理员后台</p>
                  <h1 className="mt-2 text-3xl font-semibold tracking-normal text-ink">
                    现金与经营统计
                  </h1>
                </div>
                <div className="rounded-[18px] border border-cash-100/80 bg-cash-50/80 px-4 py-3 text-right shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                  <p className="text-sm font-medium text-cash-700">
                    当前理论现金总金额
                  </p>
                  <p className="mt-1 text-3xl font-semibold text-cash-700">
                    {formatRmb(snapshot.current_balance)}
                  </p>
                </div>
              </div>
            </section>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="本月收入"
                value={formatRmb(snapshot.period_income)}
                icon={ArrowUpRight}
                tone="green"
              />
              <MetricCard
                label="本月支出"
                value={formatRmb(snapshot.period_expense)}
                icon={ArrowDownRight}
                tone="red"
              />
              <MetricCard
                label="经营净收支"
                value={formatRmb(snapshot.operation_net)}
                icon={Wallet}
                tone="green"
              />
              <MetricCard
                label="家庭累计支出"
                value={formatRmb(snapshot.family_total_expense)}
                icon={HomeIcon}
                tone="amber"
              />
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <MetricCard
                label="本月检测车辆"
                value={`${snapshot.period_inspections} 辆`}
                hint={`黄牌600 ${snapshot.period_fee_600} 辆，小车400 ${snapshot.period_fee_400} 辆，摩托150 ${snapshot.period_fee_150} 辆，三轮180 ${snapshot.period_fee_180} 辆`}
                icon={CarFront}
              />
              <MetricCard
                label="本月综检"
                value={`${snapshot.period_fee_350} 辆`}
                hint="社会运营车辆附加服务"
                icon={Wallet}
                tone="amber"
              />
              <MetricCard
                label="本月净变化"
                value={formatRmb(snapshot.period_net)}
                icon={CalendarDays}
              />
            </div>

            <div className="grid gap-5">
              <section className="apple-surface p-4 sm:p-5">
                <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-ink">
                  <BarChart3 className="size-5 text-slate-500" aria-hidden="true" />
                  支出分类
                </h2>
                {snapshot.category_breakdown.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-slate-300/80 bg-white/45 p-5 text-center text-sm text-slate-500">
                    本月暂无支出
                  </p>
                ) : (
                  <div className="space-y-3">
                    {snapshot.category_breakdown.map((category) => (
                      <div
                        key={category.category_code}
                        className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50/75 px-3 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
                      >
                        <div>
                          <p className="text-sm font-semibold text-ink">
                            {category.category_name}
                          </p>
                          <p className="mt-1 text-xs font-medium text-slate-500">
                            {category.count} 笔
                          </p>
                        </div>
                        <p className="text-sm font-semibold text-red-600">
                          {formatRmb(category.amount)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <section>
              <h2 className="mb-3 text-lg font-semibold text-ink">最近流水</h2>
              <CashRecords records={snapshot.recent_entries} />
            </section>
          </>
        )}
      </main>
    </AppShell>
  );
}
