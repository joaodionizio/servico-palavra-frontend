"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { passwordRecoveryEnabled } from "@/lib/passwordRecovery";
import { offerRecoveryEmail } from "@/lib/recoveryEmail";
import { getSafePostLoginRedirect } from "@/lib/safeRedirect";
import { getAuthTransportErrorMessage, useAuthSubmission } from "@/hooks/useAuthSubmission";

function SessionExpiredNotice() {
  const params = useSearchParams();
  if (params.get("expired") !== "1") return null;

  return (
    <p className="mt-5 animate-fade-in rounded-xl border border-amber-100 bg-amber-50 p-4 text-sm font-medium text-amber-700">
      Sua sessão não está mais válida. Entre novamente para continuar.
    </p>
  );
}

export function LoginForm() {
  const router = useRouter();
  const { signIn } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<{ field: "email" | "senha"; message: string } | null>(null);
  const { loading, progress, start, finish } = useAuthSubmission();
  const emailInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      document.documentElement.classList.remove("login-transitioning");
    };
  }, []);

  function openExistingBook() {
    const book = document.querySelector<HTMLElement>(".word-sculpture");

    if (!book) {
      return;
    }

    const bounds = book.getBoundingClientRect();
    book.style.setProperty("--book-start-left", `${bounds.left}px`);
    book.style.setProperty("--book-start-top", `${bounds.top}px`);
    book.style.setProperty("--book-start-size", `${bounds.width}px`);
    book.style.setProperty("--book-start-height", `${bounds.height}px`);
    book.classList.add("is-login-opening");
    document.documentElement.classList.add("login-transitioning");
  }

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
      openExistingBook();
      router.push(getSafePostLoginRedirect(new URLSearchParams(window.location.search).get("redirect")));
    } catch (err) {
      if (!formElement.isConnected) return;
      setError(getAuthTransportErrorMessage(err) ?? (err instanceof Error ? err.message : "Não foi possível entrar. Tente novamente."));
      finish();
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col justify-center p-8 md:p-12">
      <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#D3A900]">Bem-vindo</p>

      <h2 className="mt-3 text-3xl font-black tracking-tight text-[#003A70]">Entrar na conta</h2>

      <p className="mt-2 text-slate-500">Acesse para continuar sua formação.</p>

      {!error && <Suspense fallback={null}><SessionExpiredNotice /></Suspense>}

      <div className="mt-8 space-y-5">
        <div>
          <label htmlFor="login-email" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
            Endereço de e-mail
          </label>
          <input
            ref={emailInput}
            id="login-email"
            className="login-field w-full rounded-none border-0 border-b border-slate-200 bg-transparent px-0 py-4 outline-none transition-all duration-300 placeholder:text-slate-400 focus:border-[#004B87] focus:ring-0"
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
            <p id="login-email-error" role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">{fieldError.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="login-password" className="sr-only">Senha</label>
          <input
            id="login-password"
            className="login-field w-full rounded-none border-0 border-b border-slate-200 bg-transparent px-0 py-4 outline-none transition-all duration-300 placeholder:text-slate-400 focus:border-[#004B87] focus:ring-0"
            placeholder="Sua senha"
            type="password"
            name="senha"
            autoComplete="current-password"
            aria-invalid={fieldError?.field === "senha" || undefined}
            aria-describedby={fieldError?.field === "senha" ? "login-password-error" : undefined}
            onChange={() => { if (fieldError?.field === "senha") setFieldError(null); }}
            required
          />
          {fieldError?.field === "senha" && (
            <p id="login-password-error" role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">{fieldError.message}</p>
          )}
        </div>
      </div>

      {passwordRecoveryEnabled && (
        <div className="mt-4 flex justify-end">
          <Link href="/esqueci-senha" onClick={(event) => {
            if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0) {
              offerRecoveryEmail(emailInput.current?.value ?? "");
            }
          }} className="text-sm font-bold text-[#004B87] transition-colors hover:text-[#D3A900] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004B87] focus-visible:ring-offset-4">
            Esqueci minha senha
          </Link>
        </div>
      )}

      {error && <p role="alert" className="mt-5 animate-fade-in rounded-xl border border-red-100 bg-red-50 p-4 text-sm font-medium text-red-600">{error}</p>}

      <button
        disabled={loading}
        aria-busy={loading}
        className="mt-8 w-full rounded-full bg-[#004B87] px-5 py-4 font-bold text-white transition-all hover:-translate-y-1 hover:bg-[#003366] hover:shadow-[0_18px_40px_rgba(0,75,135,.22)] disabled:transform-none disabled:opacity-60"
      >
        {loading ? <span className="button-loading"><i className="action-orbit" aria-hidden="true" />Entrando...</span> : "Entrar"}
      </button>
      <p role="status" aria-atomic="true" className={progress ? "mt-3 text-center text-sm text-slate-600 dark:text-slate-300" : "sr-only"}>
        {progress ?? (loading ? "Entrando..." : "")}
      </p>

      <p className="mt-8 text-center text-sm text-slate-500">
        Ainda não tem conta?{" "}
        <Link href="/cadastro" className="font-bold text-[#004B87] transition-colors hover:text-[#D3A900]">
          Criar conta
        </Link>
      </p>
    </form>
  );
}
