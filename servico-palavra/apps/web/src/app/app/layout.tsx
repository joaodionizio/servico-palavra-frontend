import { SessionStart } from "@/components/auth/SessionStart";
import { ReadingArtworkPreload } from "@/components/layout/ReadingArtworkPreload";
import { AuthGate } from "@/components/auth/AuthGate";
import { AppShell } from "@/components/layout/AppShell";

export default function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
    <SessionStart />
    <ReadingArtworkPreload />
    <AuthGate>
      <AppShell>{children}</AppShell>
    </AuthGate>
    </>
  );
}
