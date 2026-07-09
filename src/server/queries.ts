import { redirect } from "next/navigation";
import type { SupabaseClient, User } from "@supabase/supabase-js";

import { hasSupabaseEnv } from "@/lib/env";
import { getLocalProfile } from "@/lib/local/auth";
import {
  getLocalAdminSnapshot,
  getLocalCashRecords,
  getLocalEmployeeAccounts,
  getLocalHomeSnapshot
} from "@/lib/local/service";
import { isLocalDesktopMode } from "@/lib/runtime";
import { createClient } from "@/lib/supabase/server";
import type {
  AdminSnapshot,
  CashDirection,
  CashEntryListItem,
  CashRecordFilters,
  EmployeeAccount,
  HomeSnapshot,
  Profile
} from "@/types/app";

export type AuthContext = {
  supabase: SupabaseClient | null;
  user: User | { id: string };
  profile: Profile;
};

const emptyEntries: CashEntryListItem[] = [];

export const defaultHomeSnapshot: HomeSnapshot = {
  current_balance: "0.00",
  initial_cash_balance: "0.00",
  total_income: "0.00",
  total_expense: "0.00",
  today_income: "0.00",
  today_expense: "0.00",
  today_net: "0.00",
  today_inspections: 0,
  today_fee_600: 0,
  today_fee_400: 0,
  today_fee_180: 0,
  today_fee_150: 0,
  today_fee_350: 0,
  recent_entries: emptyEntries,
  recent_income_entries: emptyEntries,
  recent_expense_entries: emptyEntries
};

export const defaultAdminSnapshot: AdminSnapshot = {
  ...defaultHomeSnapshot,
  period_income: "0.00",
  period_expense: "0.00",
  period_net: "0.00",
  period_inspections: 0,
  period_fee_600: 0,
  period_fee_400: 0,
  period_fee_180: 0,
  period_fee_150: 0,
  period_fee_350: 0,
  operation_net: "0.00",
  family_total_expense: "0.00",
  category_breakdown: [],
  daily_summaries: []
};

const cashDirectionValues: CashDirection[] = ["income", "expense"];

export async function requireAuth(): Promise<AuthContext> {
  if (!hasSupabaseEnv()) {
    redirect("/setup");
  }

  if (isLocalDesktopMode()) {
    const profile = await getLocalProfile();

    if (!profile) {
      redirect("/login");
    }

    if (!profile.active) {
      redirect("/no-access");
    }

    return {
      supabase: null,
      user: { id: profile.id },
      profile
    };
  }

  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, role, active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.active) {
    redirect("/no-access");
  }

  return { supabase, user, profile: profile as Profile };
}

export async function getHomeSnapshot(supabase: SupabaseClient | null) {
  if (isLocalDesktopMode()) {
    return getLocalHomeSnapshot();
  }

  if (!supabase) {
    return defaultHomeSnapshot;
  }

  const { data, error } = await supabase.rpc("get_cash_home_snapshot");

  if (error || !data) {
    return defaultHomeSnapshot;
  }

  const snapshot = data as Partial<HomeSnapshot>;
  const recentEntries = snapshot.recent_entries ?? emptyEntries;

  return {
    ...defaultHomeSnapshot,
    ...snapshot,
    recent_entries: recentEntries,
    recent_income_entries:
      snapshot.recent_income_entries ??
      recentEntries.filter((record) => record.direction === "income").slice(0, 5),
    recent_expense_entries:
      snapshot.recent_expense_entries ??
      recentEntries.filter((record) => record.direction === "expense").slice(0, 5)
  } as HomeSnapshot;
}

export async function getAdminSnapshot(
  supabase: SupabaseClient | null,
  fromDate?: string,
  toDate?: string
) {
  if (isLocalDesktopMode()) {
    return getLocalAdminSnapshot(fromDate, toDate);
  }

  if (!supabase) {
    return defaultAdminSnapshot;
  }

  const { data, error } = await supabase.rpc("get_admin_dashboard_snapshot", {
    p_from: fromDate || null,
    p_to: toDate || null
  });

  if (error || !data) {
    return defaultAdminSnapshot;
  }

  return data as AdminSnapshot;
}

export async function getCashRecords(
  supabase: SupabaseClient | null,
  filters: CashRecordFilters = {}
) {
  if (isLocalDesktopMode()) {
    return getLocalCashRecords(filters);
  }

  if (!supabase) {
    return [] as CashEntryListItem[];
  }

  const { data, error } = await supabase.rpc("get_cash_records", {
    p_limit: 200,
    p_from: filters.fromDate || null,
    p_to: filters.toDate || null,
    p_direction:
      filters.direction && cashDirectionValues.includes(filters.direction)
        ? filters.direction
        : null,
    p_category_code: filters.categoryCode || null,
    p_plate_number: filters.plateNumber || null,
    p_min_amount: filters.minAmount || null,
    p_max_amount: filters.maxAmount || null
  });

  if (error || !data) {
    return [] as CashEntryListItem[];
  }

  return data as CashEntryListItem[];
}

export async function getEmployeeAccounts(supabase: SupabaseClient | null) {
  if (isLocalDesktopMode()) {
    return getLocalEmployeeAccounts();
  }

  if (!supabase) {
    return [] as EmployeeAccount[];
  }

  const { data, error } = await supabase.rpc("get_employee_accounts");

  if (error || !data) {
    return [] as EmployeeAccount[];
  }

  return data as EmployeeAccount[];
}
