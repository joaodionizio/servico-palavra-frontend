import { Suspense } from "react";
import { RecoveryAuthShell } from "@/components/auth/RecoveryAuthShell";
import { RecoveryUnavailable } from "@/components/auth/RecoveryUnavailable";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { passwordRecoveryEnabled } from "@/lib/passwordRecovery";

export const metadata = { title: "Redefinição de senha | Serviço da Palavra" };

export default function ResetPasswordPage() {
  return (
    <RecoveryAuthShell>
      {passwordRecoveryEnabled ? (
        <Suspense fallback={<div className="p-8 text-sm text-slate-500 md:p-12">Carregando recuperação...</div>}>
          <ResetPasswordForm />
        </Suspense>
      ) : <RecoveryUnavailable clearResetLink />}
    </RecoveryAuthShell>
  );
}
