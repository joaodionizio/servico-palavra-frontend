import { SessionStart } from "@/components/auth/SessionStart";
import { AuthGate } from "@/components/auth/AuthGate";
import { AppShell } from "@/components/layout/AppShell";
import "../admin-experience.css";

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
    <SessionStart />
    <AuthGate requiredRole="Admin">
      <AppShell admin>
        <div className="admin-area">{children}</div>
      </AppShell>
    </AuthGate>
    </>
  );
}
