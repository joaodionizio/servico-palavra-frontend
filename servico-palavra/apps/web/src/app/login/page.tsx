import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { AuthLayout } from "@/components/auth/AuthLayout";

export const metadata = { title: "Entrar na conta | Serviço da Palavra" };

export default function LoginPage() {
  return (
    <AuthLayout variant="login">
      <Suspense><LoginForm /></Suspense>
    </AuthLayout>
  );
}
