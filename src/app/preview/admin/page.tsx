import { notFound } from "next/navigation";
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CarFront,
  Home as HomeIcon,
  Wallet
} from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { CashRecords } from "@/components/cash-records";
import { MetricCard } from "@/components/metric-card";
import { formatRmb } from "@/lib/money";
import type { AdminSnapshot, Profile } from "@/types/app";

const previewProfile: Profile = {
  id: "preview",
  full_name: "管理员",
  role: "admin",
  active: true
};

const previewSnapshot: AdminSnapshot = {
  current_balance: "105000.00",
  initial_cash_balance: "100000.00",
  total_income: "45000.00",
  total_expense: "40000.00",
  today_income: "1250.00",
  today_expense: "500.00",
  today_net: "750.00",
  today_inspections: 5,
  today_fee_600: 1,
  today_fee_400: 2,
  today_fee_180: 1,
  today_fee_150: 1,
  today_fee_350: 3,
  period_income: "45000.00",
  period_expense: "40000.00",
  period_net: "5000.00",
  period_inspections: 150,
  period_fee_600: 45,
  period_fee_400: 70,
  period_fee_180: 18,
  period_fee_150: 17,
  period_fee_350: 36,
  operation_net: "25000.00",
  family_total_expense: "20000.00",
  category_breakdown: [
    {
      category_code: "wages",
      category_name: "工资支出",
      category_group: "operation",
      amount: "5000.00",
      count: 1
    },
    {
      category_code: "device_purchase",
      category_name: "设备采购",
      category_group: "operation",
      amount: "10000.00",
      count: 1
    },
    {
      category_code: "family_expense",
      category_name: "家庭开销",
      category_group: "family",
      amount: "20000.00",
      count: 3
    }
  ],
  daily_summaries: [],
  recent_income_entries: [
    {
      id: "1",
      direction: "income",
      category_code: "inspection_income",
      category_name: "检测收入",
      category_group: "income",
      subcategory: "小车检测",
      plate_number: "粤B12345",
      amount: "400.00",
      occurred_at: "2026-07-08T09:30:00+08:00",
      notes: null
    },
    {
      id: "2",
      direction: "income",
      category_code: "inspection_income",
      category_name: "检测收入",
      category_group: "income",
      subcategory: "综检",
      plate_number: "粤B67890",
      amount: "350.00",
      occurred_at: "2026-07-08T10:15:00+08:00",
      notes: null
    }
  ],
  recent_expense_entries: [
    {
      id: "3",
      direction: "expense",
      category_code: "family_expense",
      category_name: "家庭开销",
      category_group: "family",
      subcategory: null,
      plate_number: null,
      amount: "1200.00",
      occurred_at: "2026-07-08T11:10:00+08:00",
      notes: "生活采购"
    }
  ],
  recent_entries: [
    {
      id: "1",
      direction: "income",
      category_code: "inspection_income",
      category_name: "检测收入",
      category_group: "income",
      subcategory: "小车检测",
      plate_number: "粤B12345",
      amount: "400.00",
      occurred_at: "2026-07-08T09:30:00+08:00",
      notes: null
    },
    {
      id: "2",
      direction: "income",
      category_code: "inspection_income",
      category_name: "检测收入",
      category_group: "income",
      subcategory: "综检",
      plate_number: "粤B67890",
      amount: "350.00",
      occurred_at: "2026-07-08T10:15:00+08:00",
      notes: null
    },
    {
      id: "3",
      direction: "expense",
      category_code: "family_expense",
      category_name: "家庭开销",
      category_group: "family",
      subcategory: null,
      plate_number: null,
      amount: "1200.00",
      occurred_at: "2026-07-08T11:10:00+08:00",
      notes: "生活采购"
    }
  ]
};

export default function PreviewAdminPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return (
    <AppShell profile={previewProfile}>
      <main className="space-y-5">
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
                {formatRmb(previewSnapshot.current_balance)}
              </p>
            </div>
          </div>
        </section>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="本月收入"
            value={formatRmb(previewSnapshot.period_income)}
            icon={ArrowUpRight}
            tone="green"
          />
          <MetricCard
            label="本月支出"
            value={formatRmb(previewSnapshot.period_expense)}
            icon={ArrowDownRight}
            tone="red"
          />
          <MetricCard
            label="经营净收支"
            value={formatRmb(previewSnapshot.operation_net)}
            icon={Wallet}
            tone="green"
          />
          <MetricCard
            label="家庭累计支出"
            value={formatRmb(previewSnapshot.family_total_expense)}
            icon={HomeIcon}
            tone="amber"
          />
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <MetricCard
            label="本月检测车辆"
            value={`${previewSnapshot.period_inspections} 辆`}
            hint={`黄牌600 ${previewSnapshot.period_fee_600} 辆，小车400 ${previewSnapshot.period_fee_400} 辆，摩托150 ${previewSnapshot.period_fee_150} 辆，三轮180 ${previewSnapshot.period_fee_180} 辆`}
            icon={CarFront}
          />
          <MetricCard
            label="本月综检"
            value={`${previewSnapshot.period_fee_350} 辆`}
            hint="社会运营车辆附加服务"
            icon={Wallet}
            tone="amber"
          />
          <MetricCard
            label="本月净变化"
            value={formatRmb(previewSnapshot.period_net)}
            icon={CalendarDays}
          />
        </div>

        <div className="grid gap-5">
          <section className="apple-surface p-4 sm:p-5">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-ink">
              <BarChart3 className="size-5 text-slate-500" aria-hidden="true" />
              支出分类
            </h2>
            <div className="space-y-3">
              {previewSnapshot.category_breakdown.map((category) => (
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
          </section>

        </div>

        <section>
          <h2 className="mb-3 text-lg font-semibold text-ink">最近流水</h2>
          <CashRecords records={previewSnapshot.recent_entries} />
        </section>
      </main>
    </AppShell>
  );
}
