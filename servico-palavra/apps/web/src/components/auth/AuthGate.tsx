"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import type { RevalidationFailure, RevalidationFailureKind } from "@/lib/authRevalidation";
import { reportAuthEvent } from "@/lib/authDiagnostics";
import { useAuth } from "@/hooks/useAuth";
import { BrandEyebrow } from "@/components/branding/BrandEyebrow";
import type { Usuario } from "@/types/auth";

type AuthGateProps = {
  children: React.ReactNode;
  requiredRole?: string;
  unauthorizedRedirect?: string;
};

function hasRole(usuario: Usuario, requiredRole: string) {
  return usuario.roles.some((role) => role.trim().toLowerCase() === requiredRole.trim().toLowerCase());
}

const failureMessages: Record<RevalidationFailureKind, string> = {
  forbidden: "Não foi possível autorizar a verificação da sessão. Tente novamente.",
  "rate-limited": "Muitas tentativas de conexão. Aguarde antes de tentar novamente.",
  unavailable: "O serviço está temporariamente indisponível. Tente novamente em instantes.",
  timeout: "A verificação da sessão demorou mais que o esperado. Tente novamente.",
  network: "Não foi possível conectar ao serviço. Verifique sua conexão e tente novamente.",
  invalid: "O serviço retornou uma resposta inesperada. Tente novamente.",
  cancelled: "A verificação da sessão foi interrompida. Tente novamente.",
  maintenance: "Serviço em manutenção. Tente novamente em instantes."
};

function SessionRetryButton({ retryAt, onRetry, disabled }: { retryAt?: number; onRetry: () => void; disabled: boolean }) {
  const [waiting, setWaiting] = useState(() => Boolean(retryAt && Date.now() < retryAt));
  useEffect(() => {
    if (!waiting || !retryAt) return;
    let timer: ReturnType<typeof setTimeout>;
    function update() {
      const remaining = retryAt! - Date.now();
      if (remaining <= 0) setWaiting(false);
      else timer = setTimeout(update, Math.min(remaining, 2_147_483_647));
    }
    update();
    return () => clearTimeout(timer);
  }, [retryAt, waiting]);
  return <Button type="button" disabled={waiting || disabled} onClick={onRetry}>Tentar novamente</Button>;
}

function SessionVerification({ failure, hasVerifiedUser, onRetry, onSignOut }: {
  failure?: RevalidationFailure;
  hasVerifiedUser: boolean;
  onRetry: () => void;
  onSignOut: () => Promise<void>;
}) {
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  async function logout() {
    setSigningOut(true);
    setLogoutError(null);
    try {
      await onSignOut();
    } catch {
      setLogoutError("Não foi possível concluir a saída. Tente novamente.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-8 dark:bg-slate-950">
      <section className="animate-slide-up w-full max-w-md rounded-2xl border border-gray-100 bg-white px-8 py-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-labelledby="session-verification-title">
        <BrandEyebrow variant="light" className="text-sm font-bold tracking-wide" />
        <h1 id="session-verification-title" className="mt-2 text-lg font-bold text-[#004B87] dark:text-blue-200">
          {failure ? "Não foi possível verificar sua sessão" : "Carregando..."}
        </h1>
        {failure && <p className="mt-3 text-sm text-slate-600 dark:text-slate-300" role="status">{failureMessages[failure.kind]}</p>}
        {logoutError && <p className="mt-3 text-sm text-red-700 dark:text-red-300" role="alert">{logoutError}</p>}
        {(failure || hasVerifiedUser) && <div className="mt-5 flex flex-wrap justify-center gap-3">
          {failure && <SessionRetryButton key={failure.retryAt ?? failure.kind} retryAt={failure.retryAt} onRetry={onRetry} disabled={signingOut} />}
          {hasVerifiedUser && <Button type="button" variant="secondary" loading={signingOut} loadingLabel="Saindo..." onClick={() => void logout()}>Sair</Button>}
        </div>}
      </section>
    </main>
  );
}

export function AuthGate({ children, requiredRole, unauthorizedRedirect = "/app" }: AuthGateProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { refreshUsuario, status, usuario, failure, signOut } = useAuth();

  useEffect(() => {
    if (status === "idle") {
      void refreshUsuario();
    } else if (status === "unauthenticated" || status === "expired") {
      if (window.location.pathname !== pathname) return;
      const { search, hash } = window.location;
      const returnPath = `${pathname}${search}${hash}`;
      const expired = status === "expired" ? "expired=1&" : "";
      router.replace(`/login?${expired}redirect=${encodeURIComponent(returnPath)}`);
    } else if (status === "signed-out") {
      if (window.location.pathname !== "/login") {
        reportAuthEvent("redirect_login", "signed_out");
        router.replace("/login");
      }
    }
  }, [pathname, refreshUsuario, router, status]);

  if (status !== "authenticated" || !usuario) {
    return <SessionVerification failure={failure} hasVerifiedUser={Boolean(usuario)}
      onRetry={() => void refreshUsuario()} onSignOut={signOut} />;
  }

  if (usuario && requiredRole && !hasRole(usuario, requiredRole)) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-6 dark:bg-slate-950">
        <div className="animate-slide-up max-w-md rounded-2xl border border-gray-100 bg-white px-8 py-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-bold uppercase tracking-[0.25em] text-[#FFCC00]">Acesso restrito</p>
          <h1 className="mt-3 text-2xl font-black text-[#004B87] dark:text-blue-200">Área administrativa</h1>
          <p className="mt-2 text-gray-500 dark:text-slate-300">Sua conta não possui permissão de administrador para acessar esta área.</p>
          <button
            type="button"
            onClick={() => router.replace(unauthorizedRedirect)}
            className="mt-6 rounded-xl bg-[#004B87] px-5 py-3 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-[#003366] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300/60 motion-reduce:transform-none motion-reduce:transition-none"
          >
            Voltar
          </button>
        </div>
      </main>
    );
  }

  return children;
}
