import { AppShell } from "@/components/app-shell";
import { CashRecords } from "@/components/cash-records";
import { RecordFilters } from "@/components/record-filters";
import { normalizeAmountInput } from "@/lib/money";
import { isValidPlateNumber, normalizePlateNumber } from "@/lib/plate";
import { requireAuth, getCashRecords } from "@/server/queries";
import type {
  CashCategoryOption,
  CashDirection,
  CashRecordFilters
} from "@/types/app";

type RecordsPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

const categoryOptions: CashCategoryOption[] = [
  { code: "inspection_income", label: "检测收入", direction: "income" },
  { code: "wages", label: "工资支出", direction: "expense" },
  { code: "device_purchase", label: "设备采购", direction: "expense" },
  { code: "device_repair", label: "设备维修", direction: "expense" },
  { code: "operation_other", label: "其他经营支出", direction: "expense" },
  { code: "family_expense", label: "家庭开销", direction: "expense" }
];

const categoryCodes = new Set(categoryOptions.map((category) => category.code));
const commonAmounts = new Set(["150", "180", "350", "400", "600"]);

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function validDate(value: string | undefined) {
  const normalized = value
    ?.trim()
    .replace(/\s/g, "")
    .replace(/[/.年月]/g, "-")
    .replace(/日$/, "");

  if (!normalized) {
    return undefined;
  }

  const match = normalized.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);

  if (!match) {
    return undefined;
  }

  const [, year, month, day] = match;
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

function parseFilters(params: Record<string, string | string[] | undefined>) {
  let fromDate = validDate(firstValue(params.from));
  let toDate = validDate(firstValue(params.to));
  const directionValue = firstValue(params.direction);
  const categoryCodeValue = firstValue(params.category);
  const plateValue = normalizePlateNumber(firstValue(params.plate_number) ?? null);
  const amountValue = firstValue(params.amount);
  const exactAmount =
    amountValue && commonAmounts.has(amountValue) ? amountValue : undefined;
  let minAmount = normalizeAmountInput(firstValue(params.min) ?? null) ?? undefined;
  let maxAmount = normalizeAmountInput(firstValue(params.max) ?? null) ?? undefined;

  if (exactAmount) {
    minAmount = normalizeAmountInput(exactAmount) ?? undefined;
    maxAmount = minAmount;
  }

  if (fromDate && toDate && fromDate > toDate) {
    [fromDate, toDate] = [toDate, fromDate];
  }

  if (
    minAmount &&
    maxAmount &&
    Number.parseFloat(minAmount) > Number.parseFloat(maxAmount)
  ) {
    [minAmount, maxAmount] = [maxAmount, minAmount];
  }

  return {
    fromDate,
    toDate,
    plateNumber: isValidPlateNumber(plateValue) ? plateValue : undefined,
    exactAmount,
    direction:
      directionValue === "income" || directionValue === "expense"
        ? (directionValue as CashDirection)
        : undefined,
    categoryCode:
      categoryCodeValue && categoryCodes.has(categoryCodeValue)
        ? categoryCodeValue
        : undefined,
    minAmount,
    maxAmount
  } satisfies CashRecordFilters;
}

export default async function RecordsPage({ searchParams }: RecordsPageProps) {
  const params = searchParams ? await searchParams : {};
  const filters = parseFilters(params);
  const { supabase, profile } = await requireAuth();
  const records = await getCashRecords(supabase, filters);

  return (
    <AppShell profile={profile}>
      <main className="space-y-5">
        <div>
          <h1 className="text-2xl font-semibold text-ink">流水</h1>
          <p className="mt-2 text-sm text-slate-500">
            收入和支出按发生时间倒序显示，可按日期、金额和分类筛选
          </p>
        </div>
        <RecordFilters filters={filters} categories={categoryOptions} />
        <CashRecords records={records} emptyText="没有符合条件的流水" />
      </main>
    </AppShell>
  );
}
