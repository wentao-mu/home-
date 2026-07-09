import { notFound } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { BalanceHero } from "@/components/balance-hero";
import { DetectionFeeSummary } from "@/components/detection-fee-summary";
import { InspectionPanel } from "@/components/inspection-panel";
import { MetricCard } from "@/components/metric-card";
import { RecentIncomeRecords } from "@/components/recent-flow-columns";
import { formatRmb } from "@/lib/money";
import type { HomeSnapshot, Profile } from "@/types/app";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";

const previewProfile: Profile = {
  id: "preview",
  full_name: "管理员",
  role: "admin",
  active: true
};

const previewSnapshot: HomeSnapshot = {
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
      category_code: "device_repair",
      category_name: "设备维修",
      category_group: "operation",
      subcategory: null,
      plate_number: null,
      amount: "500.00",
      occurred_at: "2026-07-08T11:10:00+08:00",
      notes: "传感器维修"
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
      category_code: "device_repair",
      category_name: "设备维修",
      category_group: "operation",
      subcategory: null,
      plate_number: null,
      amount: "500.00",
      occurred_at: "2026-07-08T11:10:00+08:00",
      notes: "传感器维修"
    }
  ]
};

export default function PreviewPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return (
    <AppShell profile={previewProfile}>
      <main className="space-y-5">
        <BalanceHero snapshot={previewSnapshot} />
        <div className="hidden grid-cols-2 gap-3 md:grid md:grid-cols-4">
          <MetricCard
            label="今日收入"
            value={formatRmb(previewSnapshot.today_income)}
            icon={ArrowUpRight}
            tone="green"
          />
          <MetricCard
            label="今日支出"
            value={formatRmb(previewSnapshot.today_expense)}
            icon={ArrowDownRight}
            tone="red"
          />
          <DetectionFeeSummary
            fees={[
              { amount: 600, label: "黄牌600", count: previewSnapshot.today_fee_600 },
              { amount: 400, label: "小车400", count: previewSnapshot.today_fee_400 },
              { amount: 180, label: "三轮180", count: previewSnapshot.today_fee_180 },
              { amount: 150, label: "摩托150", count: previewSnapshot.today_fee_150 },
              { amount: 350, label: "综检350", count: previewSnapshot.today_fee_350 }
            ]}
          />
        </div>
        <div className="max-w-xl">
          <InspectionPanel next="/preview" />
        </div>
        <RecentIncomeRecords records={previewSnapshot.recent_income_entries} />
      </main>
    </AppShell>
  );
}
