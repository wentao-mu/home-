import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { getDb, getInvoiceStorageDir, hashPassword } from "@/lib/local/db";
import type {
  AdminSnapshot,
  CashDirection,
  CashEntryListItem,
  CashRecordFilters,
  EmployeeAccount,
  HomeSnapshot,
  InspectionKind,
  Profile
} from "@/types/app";

type CashEntryRow = {
  id: string;
  direction: CashDirection;
  category_code: string;
  category_name: string;
  category_group: string;
  subcategory: string | null;
  plate_number: string | null;
  amount: number;
  occurred_at: string;
  notes: string | null;
};

type EmployeeRow = {
  id: string;
  email: string;
  full_name: string;
  role: "employee" | "admin";
  active: 0 | 1;
  created_at: string;
};

type CategorySummaryRow = {
  category_code: string;
  category_name: string;
  category_group: string;
  amount: number;
  count: number;
};

type SqlParam = string | number | bigint | null | Uint8Array;

type FeeConfig = {
  amount: number;
  subcategory: string;
};

const shanghaiOffsetMs = 8 * 60 * 60 * 1000;

const feeConfigs: Record<InspectionKind, FeeConfig> = {
  fee_400: { amount: 400, subcategory: "小车检测" },
  fee_600: { amount: 600, subcategory: "黄牌检测" },
  fee_150: { amount: 150, subcategory: "摩托车检测" },
  fee_180: { amount: 180, subcategory: "三轮车检测" }
};

function nowIso() {
  return new Date().toISOString();
}

function moneyText(amount: number) {
  return amount.toFixed(2);
}

function shanghaiDate(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  return new Date(date.getTime() + shanghaiOffsetMs).toISOString().slice(0, 10);
}

function todayShanghaiDate() {
  return shanghaiDate(new Date());
}

function monthStartShanghaiDate() {
  return `${todayShanghaiDate().slice(0, 7)}-01`;
}

function roundMoney(amount: number) {
  return Math.round(amount * 100) / 100;
}

function toRecord(row: CashEntryRow): CashEntryListItem {
  return {
    id: row.id,
    direction: row.direction,
    category_code: row.category_code,
    category_name: row.category_name,
    category_group: row.category_group,
    subcategory: row.subcategory,
    plate_number: row.plate_number,
    amount: moneyText(row.amount),
    occurred_at: row.occurred_at,
    notes: row.notes
  };
}

function cashEntryRows(whereSql = "", params: SqlParam[] = [], limit = 100) {
  return getDb()
    .prepare(
      `
      select
        ce.id,
        ce.direction,
        ce.category_code,
        cc.name as category_name,
        cc.category_group,
        ce.subcategory,
        i.plate_number,
        ce.amount,
        ce.occurred_at,
        ce.notes
      from cash_entries ce
      join cash_categories cc on cc.code = ce.category_code
      left join inspections i
        on ce.source_table = 'inspections'
        and i.id = ce.source_id
      ${whereSql}
      order by ce.occurred_at desc
      limit ?
    `
    )
    .all(...params, Math.max(1, Math.min(limit, 500))) as CashEntryRow[];
}

function sumEntries(direction: CashDirection, fromDate?: string, toDate?: string) {
  const clauses = ["direction = ?"];
  const params: SqlParam[] = [direction];

  if (fromDate) {
    clauses.push("date(occurred_at, '+8 hours') >= ?");
    params.push(fromDate);
  }

  if (toDate) {
    clauses.push("date(occurred_at, '+8 hours') <= ?");
    params.push(toDate);
  }

  const row = getDb()
    .prepare(
      `select coalesce(sum(amount), 0) as total from cash_entries where ${clauses.join(
        " and "
      )}`
    )
    .get(...params) as { total: number };

  return row.total ?? 0;
}

function countInspectionsByKind(kind: InspectionKind, fromDate: string, toDate: string) {
  const row = getDb()
    .prepare(
      `
      select count(*) as count
      from inspections
      where kind = ?
        and date(inspected_at, '+8 hours') between ? and ?
    `
    )
    .get(kind, fromDate, toDate) as { count: number };

  return row.count;
}

function countComprehensive(fromDate: string, toDate: string) {
  const row = getDb()
    .prepare(
      `
      select count(*) as count
      from cash_entries
      where category_code = 'inspection_income'
        and subcategory = '综检'
        and date(occurred_at, '+8 hours') between ? and ?
    `
    )
    .get(fromDate, toDate) as { count: number };

  return row.count;
}

function initialCashBalance() {
  const row = getDb()
    .prepare(
      "select value from app_settings where key = 'initial_cash_balance'"
    )
    .get() as { value: string } | undefined;

  return Number.parseFloat(row?.value ?? "0") || 0;
}

export async function saveLocalInvoiceImage(
  file: File,
  userId: string,
  extension: string
) {
  const day = todayShanghaiDate();
  const relativePath = path.join(userId, day, `${crypto.randomUUID()}.${extension}`);
  const absolutePath = path.join(getInvoiceStorageDir(), relativePath);

  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
  fs.writeFileSync(absolutePath, Buffer.from(await file.arrayBuffer()));

  return relativePath;
}

export function removeLocalInvoiceImages(paths: string[]) {
  for (const relativePath of paths) {
    const absolutePath = path.join(getInvoiceStorageDir(), relativePath);

    if (absolutePath.startsWith(getInvoiceStorageDir()) && fs.existsSync(absolutePath)) {
      fs.rmSync(absolutePath, { force: true });
    }
  }
}

export function recordLocalInspection({
  kind,
  plateNumber,
  invoiceImagePath,
  includeComprehensive,
  operationVehicleNumber,
  notes,
  profile
}: {
  kind: InspectionKind;
  plateNumber: string;
  invoiceImagePath: string;
  includeComprehensive: boolean;
  operationVehicleNumber: string | null;
  notes: string | null;
  profile: Profile;
}) {
  const fee = feeConfigs[kind];

  if (!fee) {
    throw new Error("检测类型不正确");
  }

  if (includeComprehensive && !operationVehicleNumber) {
    throw new Error("请输入社会运营车辆号码");
  }

  const now = nowIso();
  const inspectionId = crypto.randomUUID();
  const finalNotes = includeComprehensive
    ? [notes, `社会运营车辆号码：${operationVehicleNumber}`]
        .filter(Boolean)
        .join("\n")
    : notes;

  const db = getDb();
  const insert = db.transaction(() => {
    db.prepare(
      `
      insert into inspections (
        id,
        kind,
        plate_number,
        fee_amount,
        invoice_image_path,
        inspected_at,
        created_by,
        notes,
        created_at
      )
      values (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    ).run(
      inspectionId,
      kind,
      plateNumber,
      fee.amount,
      invoiceImagePath,
      now,
      profile.id,
      finalNotes,
      now
    );

    db.prepare(
      `
      insert into cash_entries (
        id,
        direction,
        category_code,
        subcategory,
        amount,
        occurred_at,
        source_table,
        source_id,
        created_by,
        notes,
        created_at
      )
      values (?, 'income', 'inspection_income', ?, ?, ?, 'inspections', ?, ?, ?, ?)
    `
    ).run(
      crypto.randomUUID(),
      fee.subcategory,
      fee.amount,
      now,
      inspectionId,
      profile.id,
      finalNotes,
      now
    );

    if (includeComprehensive) {
      db.prepare(
        `
        insert into cash_entries (
          id,
          direction,
          category_code,
          subcategory,
          amount,
          occurred_at,
          source_table,
          source_id,
          created_by,
          notes,
          created_at
        )
        values (?, 'income', 'inspection_income', '综检', 350, ?, 'inspections', ?, ?, ?, ?)
      `
      ).run(crypto.randomUUID(), now, inspectionId, profile.id, finalNotes, now);
    }
  });

  insert();
  return inspectionId;
}

export function recordLocalExpense({
  categoryCode,
  amount,
  notes,
  profile
}: {
  categoryCode: string | null;
  amount: string;
  notes: string | null;
  profile: Profile;
}) {
  const category = getDb()
    .prepare(
      "select code, entry_direction from cash_categories where code = ? and entry_direction = 'expense' and active = 1"
    )
    .get(categoryCode) as { code: string } | undefined;

  if (!category) {
    throw new Error("支出分类不正确");
  }

  const numericAmount = roundMoney(Number.parseFloat(amount));

  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new Error("金额必须大于0");
  }

  const now = nowIso();
  getDb()
    .prepare(
      `
      insert into cash_entries (
        id,
        direction,
        category_code,
        amount,
        occurred_at,
        created_by,
        notes,
        created_at
      )
      values (?, 'expense', ?, ?, ?, ?, ?, ?)
    `
    )
    .run(crypto.randomUUID(), category.code, numericAmount, now, profile.id, notes, now);
}

export function getLocalHomeSnapshot(): HomeSnapshot {
  const today = todayShanghaiDate();
  const initial = initialCashBalance();
  const totalIncome = sumEntries("income");
  const totalExpense = sumEntries("expense");
  const todayIncome = sumEntries("income", today, today);
  const todayExpense = sumEntries("expense", today, today);
  const todayInspectionCount = getDb()
    .prepare(
      "select count(*) as count from inspections where date(inspected_at, '+8 hours') = ?"
    )
    .get(today) as { count: number };
  const recentEntries = cashEntryRows("", [], 12).map(toRecord);

  return {
    current_balance: moneyText(initial + totalIncome - totalExpense),
    initial_cash_balance: moneyText(initial),
    total_income: moneyText(totalIncome),
    total_expense: moneyText(totalExpense),
    today_income: moneyText(todayIncome),
    today_expense: moneyText(todayExpense),
    today_net: moneyText(todayIncome - todayExpense),
    today_inspections: todayInspectionCount.count,
    today_fee_600: countInspectionsByKind("fee_600", today, today),
    today_fee_400: countInspectionsByKind("fee_400", today, today),
    today_fee_180: countInspectionsByKind("fee_180", today, today),
    today_fee_150: countInspectionsByKind("fee_150", today, today),
    today_fee_350: countComprehensive(today, today),
    recent_entries: recentEntries,
    recent_income_entries: recentEntries
      .filter((record) => record.direction === "income")
      .slice(0, 5),
    recent_expense_entries: recentEntries
      .filter((record) => record.direction === "expense")
      .slice(0, 5)
  };
}

export function getLocalAdminSnapshot(fromDate?: string, toDate?: string): AdminSnapshot {
  const from = fromDate || monthStartShanghaiDate();
  const to = toDate || todayShanghaiDate();
  const home = getLocalHomeSnapshot();
  const periodIncome = sumEntries("income", from, to);
  const periodExpense = sumEntries("expense", from, to);
  const periodInspectionCount = getDb()
    .prepare(
      `
      select count(*) as count
      from inspections
      where date(inspected_at, '+8 hours') between ? and ?
    `
    )
    .get(from, to) as { count: number };
  const operationExpense = getDb()
    .prepare(
      `
      select coalesce(sum(ce.amount), 0) as total
      from cash_entries ce
      join cash_categories cc on cc.code = ce.category_code
      where ce.direction = 'expense'
        and cc.category_group <> 'family'
        and date(ce.occurred_at, '+8 hours') between ? and ?
    `
    )
    .get(from, to) as { total: number };
  const familyExpense = getDb()
    .prepare(
      `
      select coalesce(sum(ce.amount), 0) as total
      from cash_entries ce
      join cash_categories cc on cc.code = ce.category_code
      where ce.direction = 'expense'
        and cc.category_group = 'family'
    `
    )
    .get() as { total: number };
  const categoryRows = getDb()
    .prepare(
      `
      select
        ce.category_code,
        cc.name as category_name,
        cc.category_group,
        coalesce(sum(ce.amount), 0) as amount,
        count(*) as count
      from cash_entries ce
      join cash_categories cc on cc.code = ce.category_code
      where ce.direction = 'expense'
        and date(ce.occurred_at, '+8 hours') between ? and ?
      group by ce.category_code, cc.name, cc.category_group
      order by amount desc
    `
    )
    .all(from, to) as CategorySummaryRow[];

  return {
    ...home,
    period_income: moneyText(periodIncome),
    period_expense: moneyText(periodExpense),
    period_net: moneyText(periodIncome - periodExpense),
    period_inspections: periodInspectionCount.count,
    period_fee_600: countInspectionsByKind("fee_600", from, to),
    period_fee_400: countInspectionsByKind("fee_400", from, to),
    period_fee_180: countInspectionsByKind("fee_180", from, to),
    period_fee_150: countInspectionsByKind("fee_150", from, to),
    period_fee_350: countComprehensive(from, to),
    operation_net: moneyText(periodIncome - operationExpense.total),
    family_total_expense: moneyText(familyExpense.total),
    category_breakdown: categoryRows.map((row) => ({
      category_code: row.category_code,
      category_name: row.category_name,
      category_group: row.category_group,
      amount: moneyText(row.amount),
      count: row.count
    })),
    daily_summaries: [],
    recent_entries: cashEntryRows("", [], 18).map(toRecord)
  };
}

export function getLocalCashRecords(filters: CashRecordFilters = {}) {
  const clauses = ["1 = 1"];
  const params: SqlParam[] = [];

  if (filters.fromDate) {
    clauses.push("date(ce.occurred_at, '+8 hours') >= ?");
    params.push(filters.fromDate);
  }

  if (filters.toDate) {
    clauses.push("date(ce.occurred_at, '+8 hours') <= ?");
    params.push(filters.toDate);
  }

  if (filters.direction) {
    clauses.push("ce.direction = ?");
    params.push(filters.direction);
  }

  if (filters.categoryCode) {
    clauses.push("ce.category_code = ?");
    params.push(filters.categoryCode);
  }

  if (filters.plateNumber) {
    clauses.push("i.plate_number = ?");
    params.push(filters.plateNumber);
  }

  if (filters.minAmount) {
    clauses.push("ce.amount >= ?");
    params.push(Number.parseFloat(filters.minAmount));
  }

  if (filters.maxAmount) {
    clauses.push("ce.amount <= ?");
    params.push(Number.parseFloat(filters.maxAmount));
  }

  return cashEntryRows(`where ${clauses.join(" and ")}`, params, 200).map(toRecord);
}

export function getLocalEmployeeAccounts() {
  const rows = getDb()
    .prepare(
      `
      select id, email, full_name, role, active, created_at
      from profiles
      where role = 'employee'
      order by created_at desc
    `
    )
    .all() as EmployeeRow[];

  return rows.map(
    (row): EmployeeAccount => ({
      id: row.id,
      email: row.email,
      full_name: row.full_name,
      role: row.role,
      active: row.active === 1,
      created_at: row.created_at
    })
  );
}

export function registerLocalEmployee({
  email,
  password,
  fullName,
  profile
}: {
  email: string;
  password: string;
  fullName: string;
  profile: Profile;
}) {
  if (profile.role !== "admin") {
    throw new Error("需要管理员权限");
  }

  const now = nowIso();

  try {
    getDb()
      .prepare(
        `
        insert into profiles (
          id,
          email,
          password_hash,
          full_name,
          role,
          active,
          created_at,
          updated_at
        )
        values (?, ?, ?, ?, 'employee', 1, ?, ?)
      `
      )
      .run(
        crypto.randomUUID(),
        email.toLowerCase(),
        hashPassword(password),
        fullName,
        now,
        now
      );
  } catch {
    throw new Error("该邮箱已存在");
  }
}

export function updateLocalCashRecord({
  recordId,
  amount,
  occurredAt,
  notes,
  plateNumber,
  profile
}: {
  recordId: string;
  amount: string;
  occurredAt: string;
  notes: string | null;
  plateNumber: string | null;
  profile: Profile;
}) {
  if (profile.role !== "admin") {
    throw new Error("需要管理员权限");
  }

  const entry = getDb()
    .prepare("select id, source_table, source_id from cash_entries where id = ?")
    .get(recordId) as
    | { id: string; source_table: string | null; source_id: string | null }
    | undefined;

  if (!entry) {
    throw new Error("流水记录不存在");
  }

  const numericAmount = roundMoney(Number.parseFloat(amount));

  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new Error("金额必须大于0");
  }

  const update = getDb().transaction(() => {
    getDb()
      .prepare(
        "update cash_entries set amount = ?, occurred_at = ?, notes = ? where id = ?"
      )
      .run(numericAmount, occurredAt, notes, entry.id);

    if (entry.source_table === "inspections" && entry.source_id) {
      getDb()
        .prepare(
          `
          update inspections
          set inspected_at = ?,
              notes = ?,
              plate_number = coalesce(?, plate_number)
          where id = ?
        `
        )
        .run(occurredAt, notes, plateNumber, entry.source_id);
    }
  });

  update();
}

export function deleteLocalCashRecord({
  recordId,
  profile
}: {
  recordId: string;
  profile: Profile;
}) {
  if (profile.role !== "admin") {
    throw new Error("需要管理员权限");
  }

  const entry = getDb()
    .prepare("select id, source_table, source_id from cash_entries where id = ?")
    .get(recordId) as
    | { id: string; source_table: string | null; source_id: string | null }
    | undefined;

  if (!entry) {
    throw new Error("流水记录不存在");
  }

  const invoicePaths: string[] = [];
  const remove = getDb().transaction(() => {
    if (entry.source_table === "inspections" && entry.source_id) {
      const inspection = getDb()
        .prepare("select invoice_image_path from inspections where id = ?")
        .get(entry.source_id) as { invoice_image_path: string | null } | undefined;

      if (inspection?.invoice_image_path) {
        invoicePaths.push(inspection.invoice_image_path);
      }

      getDb()
        .prepare("delete from cash_entries where source_table = 'inspections' and source_id = ?")
        .run(entry.source_id);
      getDb().prepare("delete from inspections where id = ?").run(entry.source_id);
      return;
    }

    getDb().prepare("delete from cash_entries where id = ?").run(entry.id);
  });

  remove();
  removeLocalInvoiceImages(invoicePaths);
}
