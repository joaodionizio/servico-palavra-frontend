"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { getMaintenanceSnapshot, getServerMaintenanceSnapshot, subscribeMaintenance } from "@/lib/maintenance";

export function MaintenanceBoundary({ children }: { children: ReactNode }) {
  const active = useSyncExternalStore(subscribeMaintenance, getMaintenanceSnapshot, getServerMaintenanceSnapshot);
  if (!active) return children;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-8 dark:bg-slate-950">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-8" aria-labelledby="maintenance-title">
        <h1 id="maintenance-title" className="text-2xl font-black text-[#004B87] dark:text-blue-200">Serviço em manutenção</h1>
        <p className="mt-4 text-slate-600 dark:text-slate-300" role="status">Estamos preparando melhorias no Serviço da Palavra. Tente novamente em alguns instantes.</p>
        <button type="button" onClick={() => window.location.reload()} className="mt-6 min-h-11 rounded-xl bg-[#004B87] px-5 py-3 font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2">Tentar novamente</button>
      </section>
    </main>
  );
}
