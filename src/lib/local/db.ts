import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import type { AppRole } from "@/types/app";

type SettingRow = {
  key: string;
  value: string;
};

type LocalDatabase = DatabaseSync & {
  transaction<TArgs extends unknown[], TResult>(
    fn: (...args: TArgs) => TResult
  ): (...args: TArgs) => TResult;
};

let database: LocalDatabase | null = null;
let cachedDataDir: string | null = null;

const categories = [
  ["inspection_income", "检测收入", "income", "income", 10],
  ["wages", "工资支出", "operation", "expense", 30],
  ["device_purchase", "设备采购", "operation", "expense", 40],
  ["device_repair", "设备维修", "operation", "expense", 50],
  ["operation_other", "其他经营支出", "operation", "expense", 60],
  ["family_expense", "家庭开销", "family", "expense", 70]
] as const;

function defaultDataDir() {
  if (process.platform === "darwin") {
    return path.join(
      os.homedir(),
      "Library",
      "Application Support",
      "车辆检测线流水"
    );
  }

  return path.join(os.homedir(), ".vehicle-cash-ledger");
}

export function getLocalDataDir() {
  if (cachedDataDir) {
    return cachedDataDir;
  }

  cachedDataDir = process.env.VEHICLE_LEDGER_DATA_DIR || defaultDataDir();
  fs.mkdirSync(cachedDataDir, { recursive: true });
  fs.mkdirSync(path.join(cachedDataDir, "invoices"), { recursive: true });
  return cachedDataDir;
}

export function getInvoiceStorageDir() {
  const invoiceDir = path.join(getLocalDataDir(), "invoices");
  fs.mkdirSync(invoiceDir, { recursive: true });
  return invoiceDir;
}

export function hashPassword(password: string) {
  const iterations = 120000;
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto
    .pbkdf2Sync(password, salt, iterations, 32, "sha256")
    .toString("hex");

  return `pbkdf2_sha256$${iterations}$${salt}$${hash}`;
}

export function verifyPassword(password: string, storedHash: string) {
  const [algorithm, iterationsText, salt, hash] = storedHash.split("$");

  if (algorithm !== "pbkdf2_sha256" || !iterationsText || !salt || !hash) {
    return false;
  }

  const iterations = Number.parseInt(iterationsText, 10);
  const computed = crypto
    .pbkdf2Sync(password, salt, iterations, 32, "sha256")
    .toString("hex");

  return crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(hash));
}

function withTransaction(db: DatabaseSync): LocalDatabase["transaction"] {
  return (fn) =>
    (...args) => {
      db.exec("begin immediate");

      try {
        const result = fn(...args);
        db.exec("commit");
        return result;
      } catch (error) {
        db.exec("rollback");
        throw error;
      }
    };
}

function toLocalDatabase(db: DatabaseSync): LocalDatabase {
  return Object.assign(db, {
    transaction: withTransaction(db)
  });
}

function migrate(db: LocalDatabase) {
  db.exec(`
    pragma journal_mode = wal;
    pragma foreign_keys = on;

    create table if not exists app_settings (
      key text primary key,
      value text not null
    );

    create table if not exists profiles (
      id text primary key,
      email text not null unique,
      password_hash text not null,
      full_name text not null,
      role text not null check (role in ('employee', 'admin')),
      active integer not null default 1,
      created_at text not null,
      updated_at text not null
    );

    create table if not exists cash_categories (
      code text primary key,
      name text not null,
      category_group text not null,
      entry_direction text not null,
      display_order integer not null default 100,
      active integer not null default 1
    );

    create table if not exists inspections (
      id text primary key,
      kind text not null,
      plate_number text not null,
      fee_amount real not null,
      invoice_image_path text,
      inspected_at text not null,
      created_by text not null,
      notes text,
      created_at text not null
    );

    create table if not exists cash_entries (
      id text primary key,
      direction text not null check (direction in ('income', 'expense')),
      category_code text not null references cash_categories(code),
      subcategory text,
      amount real not null,
      occurred_at text not null,
      source_table text,
      source_id text,
      created_by text not null,
      notes text,
      created_at text not null
    );

    create index if not exists inspections_inspected_at_idx on inspections (inspected_at desc);
    create index if not exists inspections_kind_inspected_at_idx on inspections (kind, inspected_at desc);
    create index if not exists cash_entries_occurred_at_idx on cash_entries (occurred_at desc);
    create index if not exists cash_entries_direction_occurred_at_idx on cash_entries (direction, occurred_at desc);
    create index if not exists cash_entries_category_occurred_at_idx on cash_entries (category_code, occurred_at desc);
    create index if not exists cash_entries_amount_idx on cash_entries (amount);
  `);

  const categoryStatement = db.prepare(`
    insert into cash_categories (
      code,
      name,
      category_group,
      entry_direction,
      display_order,
      active
    )
    values (?, ?, ?, ?, ?, 1)
    on conflict(code) do update set
      name = excluded.name,
      category_group = excluded.category_group,
      entry_direction = excluded.entry_direction,
      display_order = excluded.display_order,
      active = excluded.active
  `);

  const insertCategories = db.transaction(() => {
    for (const category of categories) {
      categoryStatement.run(...category);
    }
  });
  insertCategories();

  seedSettings(db);
  seedAdmin(db);
}

function seedSettings(db: LocalDatabase) {
  const getSetting = db
    .prepare("select key, value from app_settings where key = ?")
    .get("session_secret") as SettingRow | undefined;

  if (!getSetting) {
    db.prepare("insert into app_settings (key, value) values (?, ?)").run(
      "session_secret",
      crypto.randomBytes(32).toString("hex")
    );
  }

  db.prepare(
    "insert or ignore into app_settings (key, value) values ('initial_cash_balance', '0')"
  ).run();
}

function seedAdmin(db: LocalDatabase) {
  const profileCount = db.prepare("select count(*) as count from profiles").get() as {
    count: number;
  };

  if (profileCount.count > 0) {
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`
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
    values (?, ?, ?, ?, ?, 1, ?, ?)
  `).run(
    crypto.randomUUID(),
    "admin@example.com",
    hashPassword("Admin123456!"),
    "管理员",
    "admin" satisfies AppRole,
    now,
    now
  );
}

export function getDb() {
  if (database) {
    return database;
  }

  const dbPath = path.join(getLocalDataDir(), "ledger.sqlite");
  database = toLocalDatabase(new DatabaseSync(dbPath, { timeout: 5000 }));
  migrate(database);
  return database;
}

export function getSettingValue(key: string) {
  const row = getDb()
    .prepare("select key, value from app_settings where key = ?")
    .get(key) as SettingRow | undefined;

  return row?.value ?? null;
}
