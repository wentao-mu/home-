"use client";

import { useState } from "react";

import { SubmitButton } from "@/components/submit-button";
import { PlateNumberInput } from "@/components/plate-number-input";
import { recordInspectionAction } from "@/server/actions";
import type { InspectionKind } from "@/types/app";

type InspectionPanelProps = {
  next?: string;
};

const standardFees: Array<{ kind: InspectionKind; label: string; amount: number }> = [
  { kind: "fee_400", label: "小车", amount: 400 },
  { kind: "fee_600", label: "黄牌", amount: 600 },
  { kind: "fee_150", label: "摩托车", amount: 150 },
  { kind: "fee_180", label: "三轮车", amount: 180 }
];

const invoiceImageAccept = "image/jpeg,image/png,image/webp,image/heic,image/heif";

export function InspectionPanel({ next = "/" }: InspectionPanelProps) {
  const [includeComprehensive, setIncludeComprehensive] = useState(false);

  return (
    <section className="apple-surface p-4 sm:p-5">
      <div className="mb-3">
        <h2 className="text-lg font-semibold text-ink">检测录入</h2>
        <p className="text-sm text-slate-500">
          小车400，黄牌600，摩托车150，三轮车180
        </p>
      </div>

      <form action={recordInspectionAction} className="space-y-3">
        <input type="hidden" name="next" value={next} />
        <fieldset>
          <legend className="text-sm font-medium text-slate-700">检测金额</legend>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {standardFees.map((fee) => (
              <label key={fee.kind} className="block">
                <input
                  type="radio"
                  name="kind"
                  value={fee.kind}
                  defaultChecked={fee.kind === "fee_400"}
                  className="peer sr-only"
                  required
                />
                <span className="flex min-h-20 w-full flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white/80 px-3 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] transition peer-checked:border-cash-500 peer-checked:bg-cash-50 peer-checked:text-cash-800 peer-focus-visible:ring-4 peer-focus-visible:ring-cash-100/80">
                  <span className="text-sm font-semibold">{fee.label}</span>
                  <span className="mt-1 text-xl font-semibold leading-none">
                    {fee.amount}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/80 px-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]">
          <span>
            <span className="block text-sm font-semibold text-ink">综检 350</span>
            <span className="block text-xs font-medium text-slate-500">
              社会运营车辆附加费用
            </span>
          </span>
          <input
            type="checkbox"
            name="include_comprehensive"
            checked={includeComprehensive}
            onChange={(event) => setIncludeComprehensive(event.target.checked)}
            className="size-5 rounded border-slate-300 text-cash-600 focus:ring-cash-500"
          />
        </label>

        {includeComprehensive ? (
          <label className="block">
            <span className="text-sm font-medium text-slate-700">
              社会运营车辆号码
            </span>
            <input
              name="operation_vehicle_number"
              placeholder="请输入社会运营车辆号码"
              autoComplete="off"
              maxLength={50}
              className="apple-control mt-2 min-h-12 w-full px-3 text-base"
              required
            />
            <span className="mt-1 block text-xs font-medium text-slate-500">
              勾选综检后必须填写，会记录到综检流水备注
            </span>
          </label>
        ) : null}

        <label className="block">
          <span className="text-sm font-medium text-slate-700">车牌号</span>
          <PlateNumberInput
            className="apple-control mt-2 min-h-12 w-full px-3 text-base uppercase"
            required
          />
          <span className="mt-1 block text-xs font-medium text-slate-500">
            普通车牌 7 位，新能源 8 位，例如 粤B12345
          </span>
        </label>

        <label className="block">
          <span className="text-sm font-medium text-slate-700">专票图片</span>
          <input
            name="invoice_image"
            type="file"
            accept={invoiceImageAccept}
            className="apple-control mt-2 min-h-12 w-full px-3 py-2 text-sm file:mr-3 file:rounded-xl file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-slate-700"
            required
          />
          <span className="mt-1 block text-xs font-medium text-slate-500">
            录入前必须上传专票图片，支持 JPG、PNG、WEBP、HEIC
          </span>
        </label>

        <SubmitButton
          pendingText="正在记录"
          className="w-full rounded-[18px] bg-cash-600 text-white shadow-[0_16px_34px_rgba(19,114,54,0.22)] hover:bg-cash-700"
        >
          录入检测
        </SubmitButton>
      </form>
    </section>
  );
}
