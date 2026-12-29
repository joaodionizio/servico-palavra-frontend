"use client";

import Link from "next/link";
import { FormEvent, useLayoutEffect, useRef, useState } from "react";
import { resetPassword } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import { isStrongEnoughPassword, PASSWORD_REQUIREMENTS } from "@/lib/passwordPolicy";

const INVALID_RESET_ERROR = "Link de recuperacao invalido ou expirado.";

export function ResetPasswordForm() {
  const [link, setLink] = useState<{ userId: string; token: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalidResetLink, setInvalidResetLink] = useState(false);
  const [success, setSuccess] = useState(false);
  const [fields, setFields] = useState<{ password?: string; confirmation?: string }>({});
  const initialized = useRef(false);
  const formElement = useRef<HTMLFormElement>(null);
  const pending = useRef(false);
  const intent = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    function readLink(initial = false) {
      const { hash, search, pathname } = window.location;
      // replaceState may also trigger router history handling after the URL is clean.
      if (!hash && !search) {
        if (initial) setLink({ userId: "", token: "" });
        return;
      }
      intent.current?.abort();
      intent.current = null;
      pending.current = false;
      setLoading(false);
      formElement.current?.reset();
      setSuccess(false);
      setError(null);
      setInvalidResetLink(false);
      setFields({});
      const fragment = new URLSearchParams(hash.slice(1));
      const query = new URLSearchParams(search);
      const params = hash ? fragment : query;
      setLink({ userId: params.get("userId")?.trim() ?? "", token: params.get("token")?.trim() ?? "" });
      if (hash || search) window.history.replaceState(window.history.state, "", pathname);
    }
    // Strict Mode can run the effect twice after the URL has been cleaned.
    if (!initialized.current) {
      initialized.current = true;
      readLink(true);
    }
    const onLocationChange = () => readLink();
    window.addEventListener("hashchange", onLocationChange);
    window.addEventListener("popstate", onLocationChange);
    return () => {
      window.removeEventListener("hashchange", onLocationChange);
      window.removeEventListener("popstate", onLocationChange);
    };
  }, []);
  const userId = link?.userId ?? "";
  const token = link?.token ?? "";
  const invalidLink = !userId || !token;
  const passwordInput = useRef<HTMLInputElement>(null);
  const confirmationInput = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => () => intent.current?.abort(), []);
  const resultFocus = useRef<HTMLDivElement>(null);
  const errorFocus = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    if (success) resultFocus.current?.focus();
    else if (invalidResetLink) errorFocus.current?.focus();
  }, [success, invalidResetLink]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    setError(null);
    setFields({});
    setInvalidResetLink(false);

    const form = new FormData(event.currentTarget);
    const novaSenha = String(form.get("novaSenha") ?? "");
    const confirmarSenha = String(form.get("confirmarSenha") ?? "");

    if (!isStrongEnoughPassword(novaSenha)) {
      setFields({ password: PASSWORD_REQUIREMENTS });
      passwordInput.current?.focus();
      return;
    }
    if (!confirmarSenha || novaSenha !== confirmarSenha) {
      setFields({ confirmation: "As senhas não conferem." });
      confirmationInput.current?.focus();
      return;
    }

    pending.current = true;
    const controller = new AbortController();
    intent.current = controller;
    setLoading(true);
    try {
      await resetPassword({ userId, token, novaSenha }, controller.signal);
      if (!controller.signal.aborted) setSuccess(true);
    } catch (err) {
      if (controller.signal.aborted) return;
      const invalid = err instanceof ApiError && err.status === 400 && err.message === INVALID_RESET_ERROR;
      setInvalidResetLink(invalid);
      if (invalid) setError("Este link de recuperação é inválido ou expirou, ou já foi utilizado. Solicite um novo link.");
      else if (err instanceof ApiError && err.status === 400 && err.message === "A nova senha nao atende aos requisitos de seguranca.") {
        setError(PASSWORD_REQUIREMENTS);
      } else if (err instanceof ApiError && err.status === 429) {
        setError("Muitas tentativas. Aguarde antes de tentar novamente.");
      } else {
        setError("Não foi possível confirmar a alteração. Verifique sua conexão e tente entrar com a nova senha antes de solicitar outro link.");
      }
    } finally {
      if (intent.current === controller) {
        pending.current = false;
        setLoading(false);
      }
    }
  }

  if (link === null) return <div className="p-8 text-sm text-slate-500">Carregando recuperação...</div>;

  if (invalidLink) {
    return (
      <div className="flex flex-col justify-center p-8 md:p-12">
        <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#D3A900]">Recuperação</p>
        <h2 className="mt-3 text-3xl font-black tracking-tight text-[#003A70]">Link inválido</h2>
        <p className="mt-5 rounded-xl border border-amber-100 bg-amber-50 p-4 text-sm leading-6 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200" role="alert">
          Este link não contém todas as informações necessárias. Solicite uma nova recuperação de senha.
        </p>
        <Link href="/esqueci-senha" className="mt-8 inline-flex min-h-12 items-center justify-center rounded-full bg-[#004B87] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#003366] motion-reduce:transition-none">
          Solicitar novo link
        </Link>
      </div>
    );
  }

  if (success) {
    return (
      <div ref={resultFocus} tabIndex={-1} className="flex flex-col justify-center p-8 md:p-12">
        <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#D3A900]">Recuperação</p>
        <h2 className="mt-3 text-3xl font-black tracking-tight text-[#003A70]">Senha redefinida</h2>
        <p className="mt-5 rounded-2xl border border-emerald-100 bg-emerald-50 p-5 text-sm leading-6 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200" role="status">
          Sua senha foi alterada com sucesso. Você já pode entrar usando a nova senha.
        </p>
        <Link href="/login" className="mt-8 inline-flex min-h-12 items-center justify-center rounded-full bg-[#004B87] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#003366] motion-reduce:transition-none">
          Entrar com a nova senha
        </Link>
      </div>
    );
  }

  return (
    <form ref={formElement} method="post" noValidate onSubmit={handleSubmit} className="recovery-form flex flex-col justify-center p-8 md:p-12">
      <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#D3A900]">Recuperação</p>
      <h2 className="mt-3 text-3xl font-black tracking-tight text-[#003A70]">Crie uma nova senha</h2>
      <p className="mt-2 text-slate-500">Escolha uma senha forte para voltar a acessar sua conta.</p>

      <div className="mt-8 space-y-5">
        <RecoveryPasswordField id="new-password" name="novaSenha" label="Nova senha"
          inputRef={passwordInput} error={fields.password} />
        <RecoveryPasswordField id="confirm-password" name="confirmarSenha" label="Confirme a nova senha"
          inputRef={confirmationInput} error={fields.confirmation} />
      </div>

      <p id="password-requirements" className="mt-4 text-sm leading-6 text-slate-600 dark:text-slate-300">{PASSWORD_REQUIREMENTS}</p>

      {error && (
        <div className="mt-5 space-y-3">
          <p ref={errorFocus} tabIndex={-1} className="rounded-xl border border-red-100 bg-red-50 p-4 text-sm font-medium text-red-600 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200" role="alert">
            {error}
          </p>
          {invalidResetLink && (
            <Link href="/esqueci-senha" className="inline-flex min-h-11 items-center text-sm font-bold text-[#004B87] underline decoration-[#FFCC00] decoration-2 underline-offset-4 motion-reduce:transition-none">
              Solicitar novo link
            </Link>
          )}
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        aria-busy={loading}
        className="mt-8 min-h-12 w-full rounded-full bg-[#004B87] px-5 py-4 font-bold text-white transition-all hover:-translate-y-0.5 hover:bg-[#003366] hover:shadow-lg disabled:transform-none disabled:opacity-60 motion-reduce:transform-none motion-reduce:transition-none"
      >
        {loading ? "Redefinindo senha..." : "Redefinir senha"}
      </button>

      <p role="status" className="sr-only">{loading ? "Redefinição em andamento." : ""}</p>
      <Link href="/login" className="mt-6 text-center text-sm font-bold text-[#004B87] transition-colors hover:text-[#D3A900] motion-reduce:transition-none">
        Voltar para o login
      </Link>
    </form>
  );
}

function RecoveryPasswordField({ id, name, label, inputRef, error }: {
  id: string;
  name: string;
  label: string;
  inputRef: React.RefObject<HTMLInputElement | null>;
  error?: string;
}) {
  const [visible, setVisible] = useState(false);
  const visibilityLabel = name === "novaSenha" ? "nova senha" : "confirmação da senha";
  return (
    <div>
      <label htmlFor={id} className="text-sm font-bold text-[#003A70]">{label}</label>
      <div className="flex items-center gap-3">
        <input ref={inputRef} id={id} name={name} className="auth-line-input mt-2 min-w-0 flex-1"
          type={visible ? "text" : "password"} autoComplete="new-password" minLength={6} required
          aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-error` : "password-requirements"} />
        <button type="button" aria-pressed={visible} aria-label={`${visible ? "Ocultar" : "Mostrar"} ${visibilityLabel}`}
          onClick={() => setVisible(!visible)}
          className="mt-2 min-h-11 rounded px-2 text-sm font-bold text-[#004B87] focus-visible:outline-2 focus-visible:outline-offset-2">
          {visible ? "Ocultar" : "Mostrar"}
        </button>
      </div>
      {error && <p id={`${id}-error`} role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
    </div>
  );
}
