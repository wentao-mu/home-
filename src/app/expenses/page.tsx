import { AppShell } from "@/components/app-shell";
import { ExpensePanel } from "@/components/expense-panel";
import { RecentExpenseRecords } from "@/components/recent-flow-columns";
import { StatusMessage } from "@/components/status-message";
import { getHomeSnapshot, requireAuth } from "@/server/queries";

type ExpensesPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ExpensesPage({ searchParams }: ExpensesPageProps) {
  const params = searchParams ? await searchParams : {};
  const { supabase, profile } = await requireAuth();
  const snapshot = await getHomeSnapshot(supabase);

  return (
    <AppShell profile={profile}>
      <main className="mx-auto max-w-3xl space-y-5">
        <StatusMessage status={params.status} message={params.message} />
        <div>
          <h1 className="text-2xl font-semibold text-ink">支出</h1>
          <p className="mt-2 text-sm text-slate-500">单独记录支出</p>
        </div>
        <ExpensePanel next="/expenses" />
        <RecentExpenseRecords records={snapshot.recent_expense_entries} />
      </main>
    </AppShell>
  );
}
