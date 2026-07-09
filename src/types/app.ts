export type AppRole = "employee" | "admin";
export type InspectionKind = "fee_600" | "fee_400" | "fee_180" | "fee_150";
export type CashDirection = "income" | "expense";

export type Profile = {
  id: string;
  full_name: string;
  role: AppRole;
  active: boolean;
};

export type EmployeeAccount = Profile & {
  email: string;
  created_at: string;
};

export type CashEntryListItem = {
  id: string;
  direction: CashDirection;
  category_code: string;
  category_name: string;
  category_group: string;
  subcategory: string | null;
  plate_number: string | null;
  amount: string;
  occurred_at: string;
  notes: string | null;
};

export type CashRecordFilters = {
  fromDate?: string;
  toDate?: string;
  plateNumber?: string;
  exactAmount?: string;
  direction?: CashDirection;
  categoryCode?: string;
  minAmount?: string;
  maxAmount?: string;
};

export type CashCategoryOption = {
  code: string;
  label: string;
  direction: CashDirection;
};

export type DailySummary = {
  date: string;
  income: string;
  expense: string;
  net: string;
};

export type CategorySummary = {
  category_code: string;
  category_name: string;
  category_group: string;
  amount: string;
  count: number;
};

export type HomeSnapshot = {
  current_balance: string;
  initial_cash_balance: string;
  total_income: string;
  total_expense: string;
  today_income: string;
  today_expense: string;
  today_net: string;
  today_inspections: number;
  today_fee_600: number;
  today_fee_400: number;
  today_fee_180: number;
  today_fee_150: number;
  today_fee_350: number;
  recent_entries: CashEntryListItem[];
  recent_income_entries: CashEntryListItem[];
  recent_expense_entries: CashEntryListItem[];
};

export type AdminSnapshot = HomeSnapshot & {
  period_income: string;
  period_expense: string;
  period_net: string;
  period_inspections: number;
  period_fee_600: number;
  period_fee_400: number;
  period_fee_180: number;
  period_fee_150: number;
  period_fee_350: number;
  operation_net: string;
  family_total_expense: string;
  category_breakdown: CategorySummary[];
  daily_summaries: DailySummary[];
};
