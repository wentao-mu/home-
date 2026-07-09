import { ShieldAlert } from "lucide-react";

export default function NoAccessPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg items-center px-5 py-10">
      <section className="apple-surface w-full p-6 text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
          <ShieldAlert className="size-6" aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-2xl font-semibold text-ink">账号未启用</h1>
        <p className="mt-3 text-sm leading-6 text-slate-500">
          请管理员在 Supabase 的 profiles 表中为该用户设置姓名、角色和启用状态。
        </p>
      </section>
    </main>
  );
}
