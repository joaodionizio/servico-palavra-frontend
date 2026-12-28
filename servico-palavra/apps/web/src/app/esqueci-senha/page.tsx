import { passwordRecoveryEnabled } from "@/lib/passwordRecovery";
import { RecoveryUnavailable } from "@/components/auth/RecoveryUnavailable";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { RecoveryAuthShell } from "@/components/auth/RecoveryAuthShell";

export const metadata = { title: "Recuperação de senha | Serviço da Palavra" };

export default function ForgotPasswordPage() {
  return (
    <RecoveryAuthShell>
      {passwordRecoveryEnabled ? <ForgotPasswordForm /> : <RecoveryUnavailable />}
    </RecoveryAuthShell>
  );
}
