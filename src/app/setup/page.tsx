import { redirect } from "next/navigation";

import { hasSupabaseEnv } from "@/lib/env";
import { SetupScreen } from "@/components/setup-screen";

export default function SetupPage() {
  if (hasSupabaseEnv()) {
    redirect("/login");
  }

  return <SetupScreen />;
}
