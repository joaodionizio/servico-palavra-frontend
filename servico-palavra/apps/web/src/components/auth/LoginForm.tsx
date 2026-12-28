"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { StatusNotice } from "@/components/ui/StatusNotice";
import { useAuth } from "@/hooks/useAuth";
import { passwordRecoveryEnabled } from "@/lib/passwordRecovery";
import { offerRecoveryEmail } from "@/lib/recoveryEmail";
import { getSafePostLoginRedirect } from "@/lib/safeRedirect";
import { getAuthTransportErrorMessage, useAuthSubmission } from "@/hooks/useAuthSubmission";

function SessionExpiredNotice() {
  const params = useSearchParams();
  if (params.get("expired") !== "1") return null;

  return (
    <StatusNotice variant="info">
      Sua sessão não está mais válida. Entre novamente para continuar.
    </StatusNotice>
  );
}

export function LoginForm() {
  const router = useRouter();
  const { signIn } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<{ field: "email" | "senha"; message: string } | null>(null);
  const { loading, progress, start, finish } = useAuthSubmission();
  const emailInput = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    const formElement = event.currentTarget;
    const email = formElement.elements.namedItem("email") as HTMLInputElement;
    const senha = formElement.elements.namedItem("senha") as HTMLInputElement;
    setError(null);

    if (!email.validity.valid) {
      setFieldError({ field: "email", message: "Informe um endereço de e-mail válido." });
      email.focus();
      return;
    }

    if (senha.validity.valueMissing) {
      setFieldError({ field: "senha", message: "Informe sua senha." });
      senha.focus();
      return;
    }

    const intent = start();
    if (!intent) return;
    setFieldError(null);

    try {
      await signIn({
        email: email.value,
        senha: senha.value
      }, intent);

      if (!formElement.isConnected) return;
      finish(true);
      router.push(getSafePostLoginRedirect(new URLSearchParams(window.location.search).get("redirect")));
    } catch (err) {
      if (!formElement.isConnected) return;
      setError(getAuthTransportErrorMessage(err) ?? (err instanceof Error ? err.message : "Não foi possível entrar. Tente novamente."));
      finish();
    }
  }

  return (
    <form method="post" noValidate onSubmit={handleSubmit} className="auth-form">
      <div className="auth-intro">
        <p className="auth-eyebrow">Bem-vindo</p>
        <h2>Entrar na conta</h2>
        <p>Acesse para continuar sua formação.</p>
      </div>

      {!error && <Suspense fallback={null}><SessionExpiredNotice /></Suspense>}

      <div className="auth-fields">
        <div className="ui-field">
          <label htmlFor="login-email">Endereço de e-mail</label>
          <input
            ref={emailInput}
            id="login-email"
            className="ui-input"
            placeholder="voce@exemplo.com"
            type="email"
            name="email"
            autoComplete="username"
            aria-invalid={fieldError?.field === "email" || undefined}
            aria-describedby={fieldError?.field === "email" ? "login-email-error" : undefined}
            onChange={() => { if (fieldError?.field === "email") setFieldError(null); }}
            required
          />
          {fieldError?.field === "email" && (
            <span id="login-email-error" role="alert" className="ui-field-error">{fieldError.message}</span>
          )}
        </div>

        <div className="ui-field">
          <label htmlFor="login-password">Sua senha</label>
          <input
            id="login-password"
            className="ui-input"
            placeholder="Digite sua senha"
            type="password"
            name="senha"
            autoComplete="current-password"
            aria-invalid={fieldError?.field === "senha" || undefined}
            aria-describedby={fieldError?.field === "senha" ? "login-password-error" : undefined}
            onChange={() => { if (fieldError?.field === "senha") setFieldError(null); }}
            required
          />
          {fieldError?.field === "senha" && (
            <span id="login-password-error" role="alert" className="ui-field-error">{fieldError.message}</span>
          )}
        </div>
      </div>

      {passwordRecoveryEnabled && (
        <div className="flex justify-end">
          <Link href="/esqueci-senha" onClick={(event) => {
            if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0) {
              offerRecoveryEmail(emailInput.current?.value ?? "");
            }
          }}>
            Esqueci minha senha
          </Link>
        </div>
      )}

      {error && <StatusNotice variant="error">{error}</StatusNotice>}

      <Button type="submit" className="auth-submit" loading={loading} loadingLabel="Entrando...">Entrar</Button>
      <p role="status" aria-atomic="true" className={progress ? "auth-password-help" : "sr-only"}>
        {progress ?? (loading ? "Entrando..." : "")}
      </p>

      <p className="auth-form-footer">
        Ainda não tem conta? <Link href="/cadastro">Criar conta</Link>
      </p>
      {!passwordRecoveryEnabled && (
        <div className="auth-recovery-disabled">
          <button type="button" disabled aria-describedby="recovery-disabled-description">Esqueci minha senha</button>
          <span id="recovery-disabled-description">Indisponível no momento</span>
        </div>
      )}
    </form>
  );
}
