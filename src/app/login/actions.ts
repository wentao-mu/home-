"use server";

import { redirect } from "next/navigation";

import { hasSupabaseEnv } from "@/lib/env";
import { signInLocal } from "@/lib/local/auth";
import { isLocalDesktopMode } from "@/lib/runtime";
import { createClient } from "@/lib/supabase/server";

export type LoginState = {
  error: string | null;
};

export async function signInAction(
  _previousState: LoginState,
  formData: FormData
): Promise<LoginState> {
  if (!hasSupabaseEnv()) {
    return { error: "请先配置 Supabase 环境变量" };
  }

  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");

  if (!email || !password) {
    return { error: "请输入邮箱和密码" };
  }

  if (isLocalDesktopMode()) {
    const signedIn = await signInLocal(email, password);

    if (!signedIn) {
      return { error: "登录失败，请检查账号或密码" };
    }

    redirect("/");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    return { error: "登录失败，请检查账号或密码" };
  }

  redirect("/");
}
