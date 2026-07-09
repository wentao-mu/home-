import { Database, ExternalLink } from "lucide-react";

export function SetupScreen() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl items-center px-5 py-10">
      <section className="apple-surface w-full p-6 sm:p-8">
        <div className="mb-6 inline-flex size-12 items-center justify-center rounded-2xl bg-cash-50 text-cash-700">
          <Database className="size-6" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold tracking-normal text-ink">
          需要先配置 Supabase
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          当前应用已经可以运行，但需要 Supabase 地址和匿名密钥后才能登录、记账和读取真实数据。
        </p>
        <div className="mt-6 rounded-[18px] bg-ink p-4 text-sm text-slate-100 shadow-[0_16px_34px_rgba(29,29,31,0.16)]">
          <p>NEXT_PUBLIC_SUPABASE_URL=...</p>
          <p>NEXT_PUBLIC_SUPABASE_ANON_KEY=...</p>
        </div>
        <p className="mt-5 text-sm leading-6 text-slate-600">
          数据库脚本在 <span className="font-mono">supabase/migrations</span>。
          执行迁移后，在 Supabase Auth 创建用户，并在 profiles 表中设置角色。
        </p>
        <a
          href="https://supabase.com/dashboard"
          target="_blank"
          rel="noreferrer"
          className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-[18px] bg-ink px-4 py-3 text-sm font-semibold text-white shadow-[0_16px_34px_rgba(29,29,31,0.16)] transition hover:bg-slate-800"
        >
          打开 Supabase
          <ExternalLink className="size-4" aria-hidden="true" />
        </a>
      </section>
    </main>
  );
}
