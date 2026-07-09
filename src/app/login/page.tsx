import { redirect } from "next/navigation";
import { Wallet } from "lucide-react";

import { LoginForm } from "@/components/login-form";
import { SetupScreen } from "@/components/setup-screen";
import { hasSupabaseEnv } from "@/lib/env";
import { getLocalProfile } from "@/lib/local/auth";
import { isLocalDesktopMode } from "@/lib/runtime";
import { createClient } from "@/lib/supabase/server";

export default async function LoginPage() {
  if (!hasSupabaseEnv()) {
    return <SetupScreen />;
  }

  if (isLocalDesktopMode()) {
    const profile = await getLocalProfile();

    if (profile) {
      redirect("/");
    }
  } else {
    const supabase = await createClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();

    if (user) {
      redirect("/");
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md items-center px-5 py-10">
      <section className="apple-surface w-full p-6 sm:p-8">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-ink text-white shadow-[0_14px_30px_rgba(29,29,31,0.18)]">
          <Wallet className="size-6" aria-hidden="true" />
        </div>
        <h1 className="mt-6 text-3xl font-semibold text-ink">登录系统</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          车辆检测线流水管理系统
        </p>
        <LoginForm />
      </section>
    </main>
  );
}
