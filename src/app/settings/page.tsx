import { Database, Settings, UserPlus, Users } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { SubmitButton } from "@/components/submit-button";
import { StatusMessage } from "@/components/status-message";
import { formatShanghaiDateTimeInput } from "@/lib/date";
import { formatRmb } from "@/lib/money";
import { isValidPlateNumber } from "@/lib/plate";
import {
  deleteCashRecordAction,
  registerEmployeeAction,
  updateCashRecordAction
} from "@/server/actions";
import {
  getCashRecords,
  getEmployeeAccounts,
  requireAuth
} from "@/server/queries";

type SettingsPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SettingsPage({ searchParams }: SettingsPageProps) {
  const params = searchParams ? await searchParams : {};
  const { supabase, profile } = await requireAuth();
  const [employees, records] = await Promise.all([
    getEmployeeAccounts(supabase),
    getCashRecords(supabase)
  ]);
  const manageableRecords = records.slice(0, 30);

  return (
    <AppShell profile={profile}>
      <main className="space-y-5">
        <StatusMessage status={params.status} message={params.message} />

        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-ink">
            <Settings className="size-6 text-slate-500" aria-hidden="true" />
            设置
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            管理员工账户，并直接修改或删除数据库流水记录
          </p>
        </div>

        {profile.role !== "admin" ? (
          <section className="rounded-2xl border border-amber-200/80 bg-amber-50/80 p-5 text-sm font-medium text-amber-900 shadow-sm">
            只有管理员可以使用设置页。
          </section>
        ) : (
          <>
            <section className="apple-surface p-4 sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-ink">
                    注册员工账户
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    注册后员工可用邮箱和密码登录
                  </p>
                </div>
                <span className="flex size-10 items-center justify-center rounded-2xl bg-cash-50 text-cash-700">
                  <UserPlus className="size-5" aria-hidden="true" />
                </span>
              </div>

              <form
                action={registerEmployeeAction}
                className="grid gap-3 md:grid-cols-3"
              >
                <input type="hidden" name="next" value="/settings" />
                <label className="block">
                  <span className="text-sm font-medium text-slate-700">
                    员工姓名
                  </span>
                  <input
                    name="full_name"
                    placeholder="例如 员工A"
                    className="apple-control mt-2 min-h-12 w-full px-3 text-base"
                    required
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700">
                    登录邮箱
                  </span>
                  <input
                    name="email"
                    type="email"
                    placeholder="employee@example.com"
                    className="apple-control mt-2 min-h-12 w-full px-3 text-base"
                    required
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700">
                    初始密码
                  </span>
                  <input
                    name="password"
                    type="password"
                    minLength={6}
                    placeholder="至少6位"
                    className="apple-control mt-2 min-h-12 w-full px-3 text-base"
                    required
                  />
                </label>
                <div className="md:col-span-3">
                  <SubmitButton className="w-full rounded-[18px] bg-ink text-white shadow-[0_16px_34px_rgba(29,29,31,0.16)] hover:bg-slate-800 md:w-auto">
                    注册员工
                  </SubmitButton>
                </div>
              </form>
            </section>

            <section className="apple-surface p-4 sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-ink">
                    员工账户列表
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    当前已注册的员工账户
                  </p>
                </div>
                <span className="flex size-10 items-center justify-center rounded-2xl bg-slate-100/80 text-slate-600">
                  <Users className="size-5" aria-hidden="true" />
                </span>
              </div>

              {employees.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-300/80 bg-white/45 p-5 text-center text-sm text-slate-500">
                  暂无员工账户
                </p>
              ) : (
                <div className="grid gap-2 md:grid-cols-2">
                  {employees.map((employee) => (
                    <div
                      key={employee.id}
                      className="rounded-2xl bg-white/70 px-3 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
                    >
                      <p className="text-sm font-semibold text-ink">
                        {employee.full_name}
                      </p>
                      <p className="mt-1 truncate text-xs font-medium text-slate-500">
                        {employee.email}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="apple-surface p-4 sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-ink">
                    流水记录管理
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    修改或删除最近30条数据库流水记录
                  </p>
                </div>
                <span className="flex size-10 items-center justify-center rounded-2xl bg-slate-100/80 text-slate-600">
                  <Database className="size-5" aria-hidden="true" />
                </span>
              </div>

              {manageableRecords.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-300/80 bg-white/45 p-5 text-center text-sm text-slate-500">
                  暂无流水记录
                </p>
              ) : (
                <div className="space-y-3">
                  {manageableRecords.map((record) => {
                    const safePlate = isValidPlateNumber(record.plate_number)
                      ? record.plate_number ?? ""
                      : "";

                    return (
                      <article
                        key={record.id}
                        className="rounded-[18px] border border-white/70 bg-white/72 p-3 shadow-[0_10px_28px_rgba(15,23,42,0.05)]"
                      >
                        <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink">
                              {record.category_name}
                              {record.subcategory
                                ? ` · ${record.subcategory}`
                                : ""}
                            </p>
                            <p className="mt-1 text-xs font-medium text-slate-500">
                              当前金额 {formatRmb(record.amount)}
                              {record.plate_number
                                ? ` · 车牌 ${record.plate_number}`
                                : ""}
                            </p>
                          </div>
                          <span
                            className={
                              record.direction === "income"
                                ? "w-fit rounded-full bg-cash-50 px-2.5 py-1 text-xs font-semibold text-cash-700"
                                : "w-fit rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-600"
                            }
                          >
                            {record.direction === "income" ? "收入" : "支出"}
                          </span>
                        </div>

                        <form
                          action={updateCashRecordAction}
                          className="grid gap-3 md:grid-cols-4"
                        >
                          <input type="hidden" name="next" value="/settings" />
                          <input
                            type="hidden"
                            name="record_id"
                            value={record.id}
                          />
                          <label className="block">
                            <span className="text-sm font-medium text-slate-700">
                              金额
                            </span>
                            <input
                              name="amount"
                              type="number"
                              min="0.01"
                              step="0.01"
                              defaultValue={record.amount}
                              className="apple-control mt-2 min-h-12 w-full px-3 text-base"
                              required
                            />
                          </label>
                          <label className="block">
                            <span className="text-sm font-medium text-slate-700">
                              发生时间
                            </span>
                            <input
                              name="occurred_at"
                              type="datetime-local"
                              defaultValue={formatShanghaiDateTimeInput(
                                record.occurred_at
                              )}
                              className="apple-control mt-2 min-h-12 w-full px-3 text-base"
                              required
                            />
                          </label>
                          <label className="block">
                            <span className="text-sm font-medium text-slate-700">
                              车牌号
                            </span>
                            <input
                              name="plate_number"
                              defaultValue={safePlate}
                              placeholder="仅检测记录"
                              className="apple-control mt-2 min-h-12 w-full px-3 text-base uppercase"
                            />
                          </label>
                          <label className="block">
                            <span className="text-sm font-medium text-slate-700">
                              备注
                            </span>
                            <input
                              name="notes"
                              defaultValue={record.notes ?? ""}
                              placeholder="可选"
                              className="apple-control mt-2 min-h-12 w-full px-3 text-base"
                            />
                          </label>
                          <div className="flex gap-2 md:col-span-4">
                            <SubmitButton
                              pendingText="保存中"
                              className="flex-1 rounded-[18px] bg-ink text-white shadow-[0_12px_24px_rgba(29,29,31,0.12)] hover:bg-slate-800 sm:flex-none"
                            >
                              保存修改
                            </SubmitButton>
                          </div>
                        </form>

                        <form action={deleteCashRecordAction} className="mt-2">
                          <input type="hidden" name="next" value="/settings" />
                          <input
                            type="hidden"
                            name="record_id"
                            value={record.id}
                          />
                          <SubmitButton
                            pendingText="删除中"
                            className="w-full rounded-[18px] bg-red-50 text-red-700 hover:bg-red-100 sm:w-auto"
                          >
                            删除记录
                          </SubmitButton>
                        </form>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </AppShell>
  );
}
