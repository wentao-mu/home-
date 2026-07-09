"use client";

import { useActionState } from "react";
import { LockKeyhole, Mail } from "lucide-react";

import { signInAction, type LoginState } from "@/app/login/actions";
import { SubmitButton } from "@/components/submit-button";

const initialState: LoginState = {
  error: null
};

export function LoginForm() {
  const [state, formAction] = useActionState(signInAction, initialState);

  return (
    <form action={formAction} className="mt-8 space-y-4">
      {state.error ? (
        <div className="rounded-2xl border border-red-200/80 bg-red-50/80 px-4 py-3 text-sm font-medium text-red-700">
          {state.error}
        </div>
      ) : null}

      <label className="block">
        <span className="text-sm font-medium text-slate-700">邮箱</span>
        <span className="apple-control mt-2 flex min-h-12 items-center gap-2 px-3">
          <Mail className="size-4 text-slate-400" aria-hidden="true" />
          <input
            name="email"
            type="email"
            autoComplete="email"
            className="w-full border-0 bg-transparent py-3 text-base outline-none"
            required
          />
        </span>
      </label>

      <label className="block">
        <span className="text-sm font-medium text-slate-700">密码</span>
        <span className="apple-control mt-2 flex min-h-12 items-center gap-2 px-3">
          <LockKeyhole className="size-4 text-slate-400" aria-hidden="true" />
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            className="w-full border-0 bg-transparent py-3 text-base outline-none"
            required
          />
        </span>
      </label>

      <SubmitButton className="w-full rounded-[18px] bg-ink text-white shadow-[0_16px_34px_rgba(29,29,31,0.16)] hover:bg-slate-800">
        登录
      </SubmitButton>
    </form>
  );
}
