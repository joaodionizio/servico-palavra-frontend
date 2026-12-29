"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { StatusNotice } from "@/components/ui/StatusNotice";
import { useAuth } from "@/hooks/useAuth";
import { getAuthTransportErrorMessage, useAuthSubmission } from "@/hooks/useAuthSubmission";
import { ApiError, SessionChangedError, SessionTransitionTimeoutError } from "@/lib/api";
import { isStrongEnoughPassword, PASSWORD_REQUIREMENTS } from "@/lib/passwordPolicy";

function getRegisterErrorMessage(err: unknown) {
  if (err instanceof Error && err.message === "Aguarde a operação de sessão em andamento e tente novamente.") {
    return err.message;
  }
  if (err instanceof SessionChangedError || err instanceof SessionTransitionTimeoutError) {
    return err.message;
  }
  if (err instanceof ApiError && err.status === 429) {
    return "Muitas tentativas. Aguarde um momento antes de tentar novamente.";
  }
  // A resposta não revela se o endereço já está cadastrado.
  return "Não foi possível criar sua conta. Confira os dados informados e tente novamente.";
}

export function RegisterForm() {
  const router = useRouter();
  const { signUp } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<"senha" | "confirmarSenha" | null>(null);
  const { loading, progress, start, finish } = useAuthSubmission();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError(null);
    setFieldError(null);

    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const nome = String(form.get("nome") ?? "").trim();
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const senha = String(form.get("senha"));
    const confirmarSenha = String(form.get("confirmarSenha"));

    if (!nome || !email) {
      setError("Informe nome e email para criar sua conta.");
      return;
    }

    if (senha !== confirmarSenha) {
      setFieldError("confirmarSenha");
      (formElement.elements.namedItem("confirmarSenha") as HTMLInputElement).focus();
      return;
    }

    if (!isStrongEnoughPassword(senha)) {
      setFieldError("senha");
      (formElement.elements.namedItem("senha") as HTMLInputElement).focus();
      return;
    }

    const intent = start();
    if (!intent) return;
    setFieldError(null);
    setError(null);
    try {
      await signUp({
        nome,
        email,
        senha
      }, intent);
      if (formElement.isConnected) {
        finish(true);
        router.push("/app");
      }
    } catch (err) {
      if (!formElement.isConnected) return;
      setError(getAuthTransportErrorMessage(err) ?? getRegisterErrorMessage(err));
      finish();
    }
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="auth-form">
      <div className="auth-intro">
        <p className="auth-eyebrow">Nova conta</p>
        <h2>Criar cadastro</h2>
        <p>Informe seus dados para salvar seu progresso.</p>
      </div>

      <div className="auth-fields">
        <Input label="Seu nome" placeholder="Nome completo" name="nome" autoComplete="name" required />
        <Input label="Seu e-mail" placeholder="Seu e-mail" type="email" name="email" autoComplete="email" required />
        <Input label="Crie uma senha" placeholder="Digite sua senha" type="password" name="senha" autoComplete="new-password" minLength={6} required
          announceError
          error={fieldError === "senha" ? "A senha não atende aos requisitos informados." : undefined}
          onChange={() => { if (fieldError) { setFieldError(null); setError(null); } }} />
        <Input label="Confirme sua senha" placeholder="Repita sua senha" type="password" name="confirmarSenha" autoComplete="new-password" minLength={6} required
          announceError
          error={fieldError === "confirmarSenha" ? "As senhas não conferem." : undefined}
          onChange={() => { if (fieldError) { setFieldError(null); setError(null); } }} />
      </div>

      <p className="auth-password-help">{PASSWORD_REQUIREMENTS}</p>
      {error && <StatusNotice variant="error">{error}</StatusNotice>}
      <Button type="submit" className="auth-submit" loading={loading} loadingLabel="Criando conta...">Criar conta</Button>
      <p role="status" aria-atomic="true" className={progress ? "auth-password-help" : "sr-only"}>
        {progress ?? (loading ? "Criando conta..." : "")}
      </p>

      <p className="auth-form-footer">
        Já tem conta? <Link href="/login">Entrar</Link>
      </p>
    </form>
  );
}
