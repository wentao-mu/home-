"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { CalendarDays, Filter, RotateCcw } from "lucide-react";

import { PlateNumberInput } from "@/components/plate-number-input";
import type { CashCategoryOption, CashRecordFilters } from "@/types/app";

type RecordFiltersProps = {
  filters: CashRecordFilters;
  categories: CashCategoryOption[];
};

const commonAmounts = ["150", "180", "350", "400", "600"];

function DateFilterField({
  label,
  name,
  defaultValue
}: {
  label: string;
  name: string;
  defaultValue?: string;
}) {
  const [value, setValue] = useState(defaultValue ?? "");
  const pickerRef = useRef<HTMLInputElement>(null);

  function openPicker() {
    if (pickerRef.current?.showPicker) {
      pickerRef.current.showPicker();
      return;
    }

    pickerRef.current?.click();
  }

  return (
    <label className="block lg:col-span-2 xl:col-span-2">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <span className="mt-2 flex min-h-12 items-center rounded-2xl border border-slate-200/80 bg-white/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] transition focus-within:border-cash-500 focus-within:ring-4 focus-within:ring-cash-100/80">
        <input
          type="text"
          name={name}
          inputMode="numeric"
          placeholder="2026-07-08（年月日）"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className="min-h-12 min-w-0 flex-1 rounded-2xl bg-transparent px-3 text-base outline-none"
        />
        <button
          type="button"
          aria-label={`选择${label}`}
          onClick={openPicker}
          className="mr-1 inline-flex size-10 shrink-0 items-center justify-center rounded-2xl text-slate-500 transition hover:bg-slate-100 hover:text-ink"
        >
          <CalendarDays className="size-5" aria-hidden="true" />
        </button>
        <input
          ref={pickerRef}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          value={/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ""}
          onChange={(event) => setValue(event.target.value)}
          className="sr-only"
        />
      </span>
    </label>
  );
}

export function RecordFilters({ filters, categories }: RecordFiltersProps) {
  return (
    <section className="apple-surface p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">筛选流水</h2>
          <p className="mt-1 text-sm text-slate-500">按日期、金额和收支分类查找</p>
        </div>
        <span className="flex size-10 items-center justify-center rounded-2xl bg-slate-100/80 text-slate-600">
          <Filter className="size-5" aria-hidden="true" />
        </span>
      </div>

      <form className="grid gap-3 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7" action="/records">
        <DateFilterField
          label="开始日期"
          name="from"
          defaultValue={filters.fromDate}
        />

        <DateFilterField
          label="结束日期"
          name="to"
          defaultValue={filters.toDate}
        />

        <label className="block lg:col-span-1">
          <span className="text-sm font-medium text-slate-700">车牌号</span>
          <PlateNumberInput
            defaultValue={filters.plateNumber}
            placeholder="粤B12345"
            className="apple-control mt-2 min-h-12 w-full px-3 text-base"
          />
        </label>

        <label className="block lg:col-span-1">
          <span className="text-sm font-medium text-slate-700">常用金额</span>
          <select
            name="amount"
            defaultValue={filters.exactAmount ?? ""}
            className="apple-control mt-2 min-h-12 w-full px-3 text-base"
          >
            <option value="">全部金额</option>
            {commonAmounts.map((amount) => (
              <option key={amount} value={amount}>
                {amount}
              </option>
            ))}
          </select>
        </label>

        <label className="block lg:col-span-1">
          <span className="text-sm font-medium text-slate-700">最低金额</span>
          <input
            type="number"
            name="min"
            min="0"
            step="0.01"
            inputMode="decimal"
            placeholder="不限"
            defaultValue={filters.minAmount ?? ""}
            className="apple-control mt-2 min-h-12 w-full px-3 text-base"
          />
        </label>

        <label className="block lg:col-span-1">
          <span className="text-sm font-medium text-slate-700">最高金额</span>
          <input
            type="number"
            name="max"
            min="0"
            step="0.01"
            inputMode="decimal"
            placeholder="不限"
            defaultValue={filters.maxAmount ?? ""}
            className="apple-control mt-2 min-h-12 w-full px-3 text-base"
          />
        </label>

        <label className="block lg:col-span-1">
          <span className="text-sm font-medium text-slate-700">收支类型</span>
          <select
            name="direction"
            defaultValue={filters.direction ?? ""}
            className="apple-control mt-2 min-h-12 w-full px-3 text-base"
          >
            <option value="">全部</option>
            <option value="income">收入</option>
            <option value="expense">支出</option>
          </select>
        </label>

        <label className="block lg:col-span-1">
          <span className="text-sm font-medium text-slate-700">分类</span>
          <select
            name="category"
            defaultValue={filters.categoryCode ?? ""}
            className="apple-control mt-2 min-h-12 w-full px-3 text-base"
          >
            <option value="">全部分类</option>
            {categories.map((category) => (
              <option key={category.code} value={category.code}>
                {category.label}
              </option>
            ))}
          </select>
        </label>

        <div className="flex gap-2 md:col-span-2 lg:col-span-4 lg:justify-end xl:col-span-7">
          <Link
            href="/records"
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-100/80 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-200/80 lg:flex-none"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            清除
          </Link>
          <button
            type="submit"
            className="inline-flex min-h-12 flex-1 items-center justify-center rounded-2xl bg-ink px-5 py-3 text-sm font-semibold text-white shadow-[0_16px_34px_rgba(29,29,31,0.16)] transition hover:bg-slate-800 lg:flex-none"
          >
            筛选
          </button>
        </div>
      </form>
    </section>
  );
}
