import { ArrowDownRight, ArrowUpRight } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { BalanceHero } from "@/components/balance-hero";
import { DetectionFeeSummary } from "@/components/detection-fee-summary";
import { InspectionPanel } from "@/components/inspection-panel";
import { MetricCard } from "@/components/metric-card";
import { RecentIncomeRecords } from "@/components/recent-flow-columns";
import { SetupScreen } from "@/components/setup-screen";
import { StatusMessage } from "@/components/status-message";
import { hasSupabaseEnv } from "@/lib/env";
import { formatRmb } from "@/lib/money";
import { getHomeSnapshot, requireAuth } from "@/server/queries";

type PageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function HomePage({ searchParams }: PageProps) {
  if (!hasSupabaseEnv()) {
    return <SetupScreen />;
  }

  const params = searchParams ? await searchParams : {};
  const { supabase, profile } = await requireAuth();
  const snapshot = await getHomeSnapshot(supabase);

  return (
    <AppShell profile={profile}>
      <main className="space-y-5">
        <StatusMessage status={params.status} message={params.message} />
        <BalanceHero snapshot={snapshot} />

        <div className="hidden grid-cols-2 gap-3 md:grid md:grid-cols-4">
          <MetricCard
            label="今日收入"
            value={formatRmb(snapshot.today_income)}
            icon={ArrowUpRight}
            tone="green"
          />
          <MetricCard
            label="今日支出"
            value={formatRmb(snapshot.today_expense)}
            icon={ArrowDownRight}
            tone="red"
          />
          <DetectionFeeSummary
            fees={[
              { amount: 600, label: "黄牌600", count: snapshot.today_fee_600 },
              { amount: 400, label: "小车400", count: snapshot.today_fee_400 },
              { amount: 180, label: "三轮180", count: snapshot.today_fee_180 },
              { amount: 150, label: "摩托150", count: snapshot.today_fee_150 },
              { amount: 350, label: "综检350", count: snapshot.today_fee_350 }
            ]}
          />
        </div>

        <div className="w-full">
          <InspectionPanel />
        </div>

        <RecentIncomeRecords records={snapshot.recent_income_entries} />
      </main>
    </AppShell>
  );
}
