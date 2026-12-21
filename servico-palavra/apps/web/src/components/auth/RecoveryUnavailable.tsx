"use client";

import Link from "next/link";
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
    <div className="p-8 md:p-12">
      <h2 className="text-3xl font-black tracking-tight text-[#003A70]">Recuperação de senha</h2>
      <p className="mt-4 text-slate-600 dark:text-slate-300">A recuperação de senha está temporariamente indisponível.</p>
      <Link href="/login" className="mt-8 inline-flex min-h-11 items-center rounded-full bg-[#004B87] px-5 py-3 font-bold text-white">Voltar ao login</Link>
    </div>
  );
}
