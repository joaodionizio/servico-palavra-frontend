import type { ReactNode } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";

export function RecoveryAuthShell({ children }: { children: ReactNode }) {
  return <AuthLayout variant="recovery">{children}</AuthLayout>;
}
