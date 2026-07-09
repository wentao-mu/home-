import Link from "next/link";
import {
  BarChart3,
  ClipboardList,
  Home,
  LogOut,
  ReceiptText,
  Settings,
  ShieldCheck,
  Wallet
} from "lucide-react";

import { signOutAction } from "@/server/actions";
import type { Profile } from "@/types/app";

type AppShellProps = {
  profile: Profile;
  children: React.ReactNode;
};

const navItems = [
  { href: "/", label: "每日收入", icon: Home },
  { href: "/expenses", label: "支出", icon: ReceiptText },
  { href: "/records", label: "流水", icon: ClipboardList },
  { href: "/admin", label: "后台", icon: BarChart3 },
  { href: "/settings", label: "设置", icon: Settings }
];

export function AppShell({ profile, children }: AppShellProps) {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-white/60 bg-white/70 backdrop-blur-2xl">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 sm:h-16 sm:px-6">
          <Link href="/" className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-2xl bg-ink text-white shadow-[0_10px_24px_rgba(29,29,31,0.18)]">
              <Wallet className="size-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-base font-semibold leading-5 text-ink">
                车辆检测线流水
              </span>
              <span className="block text-xs font-medium text-slate-500">
                Asia/Shanghai
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-2 rounded-2xl border border-white/70 bg-white/70 px-3 py-2 text-sm font-medium text-slate-700 shadow-sm backdrop-blur-xl sm:flex">
              {profile.role === "admin" ? (
                <ShieldCheck className="size-4 text-cash-600" aria-hidden="true" />
              ) : null}
              {profile.full_name}
            </div>
            <form action={signOutAction}>
              <button
                type="submit"
                className="inline-flex size-10 items-center justify-center rounded-2xl border border-white/70 bg-white/70 text-slate-600 shadow-sm backdrop-blur-xl transition hover:bg-white"
                aria-label="退出登录"
                title="退出登录"
              >
                <LogOut className="size-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-6xl gap-6 px-4 py-5 sm:px-6">
        <aside className="hidden w-48 shrink-0 lg:block">
          <nav className="sticky top-24 space-y-1">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex min-h-11 items-center gap-3 rounded-2xl px-3 text-sm font-semibold text-slate-600 transition hover:bg-white/70 hover:text-ink hover:shadow-sm"
              >
                <item.icon className="size-4" aria-hidden="true" />
                {item.label}
              </Link>
            ))}
          </nav>
        </aside>

        <div className="min-w-0 flex-1 pb-24 lg:pb-8">{children}</div>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-white/70 bg-white/75 backdrop-blur-2xl lg:hidden">
        <div className="grid grid-cols-5">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-semibold text-slate-600"
            >
              <item.icon className="size-5" aria-hidden="true" />
              <span className="w-full truncate text-center">{item.label}</span>
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
