"use client";

import { LinkButton } from "@/components/ui/Button";
import { StatusNotice } from "@/components/ui/StatusNotice";
import { useLayoutEffect } from "react";

export function RecoveryUnavailable({ clearResetLink = false }: { clearResetLink?: boolean }) {
  useLayoutEffect(() => {
    if (!clearResetLink) return;

    function clearLink() {
      const { pathname, hash, search } = window.location;
      if (hash || search) window.history.replaceState(window.history.state, "", pathname);
    }

    clearLink();
    window.addEventListener("hashchange", clearLink);
    window.addEventListener("popstate", clearLink);
    return () => {
      window.removeEventListener("hashchange", clearLink);
      window.removeEventListener("popstate", clearLink);
    };
  }, [clearResetLink]);

  return (
    <div className="auth-recovery">
      <h2 className="auth-recovery-title">Recuperação de senha</h2>
      <StatusNotice variant="unavailable">A recuperação de senha está temporariamente indisponível.</StatusNotice>
      <LinkButton href="/login">Voltar ao login</LinkButton>
    </div>
  );
}
