"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { requestPasswordReset } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import { markRecoveryAttempt, recoveryCooldownUntil, takeRecoveryEmail } from "@/lib/recoveryEmail";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);
  const [success, setSuccess] = useState(false);
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(0);
  const initialized = useRef(false);
  const pending = useRef(false);
  const intent = useRef<AbortController | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const confirmation = useRef<HTMLHeadingElement>(null);
  const remaining = Math.max(0, Math.ceil((until - now) / 1000));

  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      const offered = takeRecoveryEmail();
      setEmail(offered);
      setUntil(recoveryCooldownUntil(offered));
      setNow(Date.now());
    }
    return () => {
      timers.current.forEach(clearTimeout);
      intent.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (success) confirmation.current?.focus();
  }, [success]);

  useEffect(() => {
    if (!until) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= until) setUntil(0);
    }, 1000);
    return () => clearInterval(timer);
  }, [until]);

  async function submit(address: string) {
    if (pending.current || recoveryCooldownUntil(address) > Date.now()) return;
    pending.current = true;
    const controller = new AbortController();
    intent.current = controller;
    markRecoveryAttempt(address);
    setUntil(recoveryCooldownUntil(address));
    setNow(Date.now());
    setLoading(true);
    setError("");
    setSlow(false);
    timers.current = [setTimeout(() => setSlow(true), 5000)];
    try {
      await requestPasswordReset({ email: address }, controller.signal);
      setSuccess(true);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof ApiError && err.status === 429) {
        setError("Muitas solicitações. Aguarde antes de tentar novamente.");
      } else {
        setError("Não foi possível confirmar a solicitação. Ela pode ter sido recebida. Aguarde antes de tentar novamente.");
      }
    } finally {
      timers.current.forEach(clearTimeout);
      // Count from the response or failure so a cold start cannot shorten the wait.
      markRecoveryAttempt(address);
      setUntil(recoveryCooldownUntil(address));
      setNow(Date.now());
      pending.current = false;
      setLoading(false);
      setSlow(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim().toLowerCase();
    if (!address || !input.current?.validity.valid) {
      setFieldError("Informe um endereço de e-mail válido.");
      input.current?.focus();
      return;
    }
    setFieldError("");
    void submit(address);
  }

  const waitText = `Aguarde ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")} para solicitar novamente.`;
  const loginLink = <Link href="/login" className="mt-6 text-center text-sm font-bold text-[#004B87] underline-offset-4 hover:underline">Voltar para entrar</Link>;

  if (success) {
    return (
      <div className="flex flex-col justify-center p-8 md:p-12">
        <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#D3A900]">Recuperação</p>
        <h2 ref={confirmation} tabIndex={-1} className="mt-3 text-3xl font-black tracking-tight text-[#003A70]">Solicitação recebida</h2>
        <p role="status" className="mt-5 rounded-2xl border border-emerald-100 bg-emerald-50 p-5 text-sm leading-6 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          Se existir uma conta com esse e-mail, você poderá receber instruções de recuperação.
        </p>
        <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">Por segurança, esta confirmação é a mesma para qualquer endereço.</p>
        <p className="mt-4 text-sm leading-6 text-slate-600 dark:text-slate-300">Confira a caixa de entrada e a pasta de spam. O recebimento pode levar alguns minutos.</p>
        {remaining > 0 && <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{waitText}</p>}
        {error && <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">{error}</p>}
        <button type="button" disabled={remaining > 0 || loading} onClick={() => void submit(email.trim().toLowerCase())}
          className="mt-5 min-h-12 rounded-full border border-[#004B87] px-5 font-bold text-[#004B87] disabled:opacity-50">
          {loading ? "Aguardando resposta..." : "Solicitar novamente"}
        </button>
        <button type="button" disabled={loading} onClick={() => { setSuccess(false); setError(""); requestAnimationFrame(() => input.current?.focus()); }}
          className="mt-3 text-sm font-bold text-[#004B87] underline">Usar outro e-mail</button>
        {loginLink}
      </div>
    );
  }

  return (
    <form method="post" noValidate onSubmit={handleSubmit} className="recovery-form flex flex-col justify-center p-8 md:p-12">
      <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#D3A900]">Recuperação</p>
      <h2 className="mt-3 text-3xl font-black tracking-tight text-[#003A70]">Esqueceu sua senha?</h2>
      <p className="mt-2 text-slate-600 dark:text-slate-300">Informe o e-mail da sua conta para solicitar a recuperação.</p>
      <div className="mt-8">
        <label htmlFor="recovery-email" className="text-sm font-bold text-[#003A70]">Endereço de e-mail</label>
        <input ref={input} id="recovery-email" className="auth-line-input mt-2" placeholder="voce@exemplo.com"
          type="email" name="email" autoComplete="email" value={email} required
          aria-invalid={!!fieldError || undefined} aria-describedby={fieldError ? "recovery-email-error" : undefined}
          onChange={(event) => {
            setEmail(event.target.value);
            setFieldError("");
            setError("");
            setUntil(recoveryCooldownUntil(event.target.value));
            setNow(Date.now());
          }} />
        {fieldError && <p id="recovery-email-error" role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{fieldError}</p>}
      </div>
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">{error}</p>}
      {remaining > 0 && !loading && <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{waitText}</p>}
      <button type="submit" disabled={loading || remaining > 0} aria-busy={loading}
        className="mt-8 min-h-12 w-full rounded-full bg-[#004B87] px-5 py-4 font-bold text-white disabled:opacity-60">
        {loading ? "Aguardando resposta..." : "Solicitar recuperação"}
      </button>
      <p role="status" aria-live="polite" className={slow ? "mt-3 text-sm text-slate-600 dark:text-slate-300" : "sr-only"}>
        {slow ? "Estamos conectando ao servidor. Isso pode levar alguns instantes." : loading ? "Solicitação em andamento." : ""}
      </p>
      {loginLink}
    </form>
  );
}
