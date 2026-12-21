"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PlanSetupForm } from "@/components/plano-biblico/PlanSetupForm";
import { Button, LinkButton } from "@/components/ui/Button";
import { StatusNotice } from "@/components/ui/StatusNotice";
import { formatPlanoDuracao } from "@/lib/planoBiblico";
import { BiblePlanConflictError, BiblePlanNotFoundError, BiblePlanUnauthorizedError, alterarPlano, criarPlano, getPlanoAtivo } from "@/services/biblePlanService";
import type { AlterarPlanoBiblicoPayload, CriarPlanoBiblicoPayload, PlanoBiblico } from "@/types/planoBiblico";

type PlanState =
  | { status: "loading" | "unauthorized" | "error" }
  | { status: "ready"; plano: PlanoBiblico | null };

async function loadActivePlan(): Promise<PlanState> {
  try {
    return { status: "ready", plano: await getPlanoAtivo() };
  } catch (error) {
    if (error instanceof BiblePlanNotFoundError) {
      return { status: "ready", plano: null };
    }
    return { status: error instanceof BiblePlanUnauthorizedError ? "unauthorized" : "error" };
  }
}

export default function ConfigurarPlanoPage() {
  const router = useRouter();
  const [state, setState] = useState<PlanState>({ status: "loading" });
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(payload: CriarPlanoBiblicoPayload | AlterarPlanoBiblicoPayload) {
    if (state.status !== "ready") {
      return;
    }

    setNotice(null);
    if (state.plano) {
      try {
        await alterarPlano(state.plano.id, {
          nome: payload.nome,
          duracaoMeses: payload.duracaoMeses,
          manterProgresso: "manterProgresso" in payload ? payload.manterProgresso : true
        });
      } catch (error) {
        if (!(error instanceof BiblePlanConflictError)) {
          throw error;
        }
        setNotice(error.message);
        setState(await loadActivePlan());
        return;
      }
    } else {
      await criarPlano({
        nome: payload.nome,
        duracaoMeses: payload.duracaoMeses
      });
    }

    router.push("/app/plano-biblico");
  }

  useEffect(() => {
    let mounted = true;
    void loadActivePlan().then((next) => {
      if (mounted) {
        setState(next);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  async function retryLoad() {
    setState({ status: "loading" });
    setState(await loadActivePlan());
  }

  if (state.status === "loading") {
    return (
      <div className="mx-auto grid max-w-5xl gap-6 animate-fade-in">
        <section className="rounded-2xl border border-gray-100 bg-white p-8 shadow-sm">
          <p className="text-sm font-bold uppercase tracking-widest text-[#FFCC00]">Plano bíblico</p>
          <h1 className="mt-3 text-3xl font-black text-[#004B87]">Configurar plano bíblico</h1>
          <p className="mt-2 text-gray-500">Preparando as opções do seu plano...</p>
        </section>
      </div>
    );
  }

  if (state.status === "unauthorized") {
    return (
      <div className="mx-auto grid max-w-5xl gap-6 animate-fade-in">
        <section className="rounded-2xl border border-gray-100 bg-white p-8 shadow-sm">
          <p className="text-sm font-bold uppercase tracking-widest text-[#FFCC00]">Plano bíblico</p>
          <h1 className="mt-3 text-3xl font-black text-[#004B87]">Acesse sua conta</h1>
          <p className="mt-2 text-gray-500">Entre novamente para configurar seu plano bíblico.</p>
          <LinkButton href="/login" variant="primary" className="mt-6">
            Entrar
          </LinkButton>
        </section>
      </div>
    );
  }

  if (state.status !== "ready") {
    return (
      <div className="mx-auto grid max-w-5xl gap-4">
        {notice && <StatusNotice>{notice}</StatusNotice>}
        <StatusNotice variant="error">Não foi possível carregar o plano ativo.</StatusNotice>
        <Button onClick={() => void retryLoad()} className="justify-self-start">Tentar novamente</Button>
      </div>
    );
  }

  const mode = state.plano ? "change" : "create";
  return (
    <div className="mx-auto grid max-w-5xl gap-6 animate-fade-in">
      <section className="page-stage">
        <p className="text-sm font-bold uppercase tracking-widest text-[#FFCC00]">Plano bíblico</p>
        <h1 className="mt-3 text-5xl font-black tracking-[-.05em] text-[#004B87] md:text-6xl">{mode === "change" ? "Alterar plano bíblico" : "Criar plano bíblico"}</h1>
        <p className="mt-2 text-gray-500">{mode === "change" ? "Ao trocar o plano, escolha como deseja tratar o progresso atual." : "Escolha a duração para iniciar seu plano personalizado."}</p>
        {state.plano && <p className="mt-2 font-semibold text-[var(--sp-brand)] dark:text-sky-100">Plano atual de {formatPlanoDuracao(state.plano)}</p>}
      </section>
      {notice && <StatusNotice>{notice}</StatusNotice>}
      <PlanSetupForm mode={mode} onSubmit={handleSubmit} submitLabel={mode === "change" ? "Salvar alteração" : "Criar plano"} />
    </div>
  );
}
