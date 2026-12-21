"use client";

import { useEffect, useState } from "react";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StatusNotice } from "@/components/ui/StatusNotice";
import { CalendarAdjustment } from "@/components/plano-biblico/CalendarAdjustment";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api";
import { PlanEndDate } from "@/components/plano-biblico/PlanEndDate";
import { BibleProgressCard } from "@/components/plano-biblico/BibleProgressCard";
import { DailyReadingCard } from "@/components/plano-biblico/DailyReadingCard";
import { ScheduleTable } from "@/components/plano-biblico/ScheduleTable";
import { formatPlanoDuracao } from "@/lib/planoBiblico";
import {
  BiblePlanNotFoundError,
  BiblePlanUnauthorizedError,
  concluirDia,
  desmarcarDia,
  getCronograma,
  getPlanoAtivo
} from "@/services/biblePlanService";
import type { DiaPlanoBiblico, PlanoBiblico } from "@/types/planoBiblico";

type PlanoViewState = "ready" | "empty" | "unauthorized" | "error";
type ActionNotice = { variant: "success" | "error" | "info"; message: string } | null;

async function fetchPlanoData() {
  const plano = await getPlanoAtivo();
  const dias = plano.id ? await getCronograma(plano.id) : [];
  return { plano, dias };
}

function buildScheduleState(plano: PlanoBiblico, dias: DiaPlanoBiblico[]) {
  const sorted = [...dias].sort((a, b) => a.dia - b.dia);
  const leituraHoje = sorted.find((dia) => dia.status === "pendente");
  const diasConcluidos = sorted.filter((dia) => dia.status === "concluido").length;
  const totalDias = sorted.length;
  const progresso = totalDias > 0 ? (diasConcluidos / totalDias) * 100 : 0;
  const sequencia = sorted.findIndex((dia) => dia.status !== "concluido");

  return {
    plano: {
      ...plano,
      leituraHoje,
      diasConcluidos,
      progresso,
      sequencia: sequencia === -1 ? sorted.length : sequencia
    },
    dias: sorted
  };
}

function getPlanoErrorState(loadError: unknown): { state: PlanoViewState; error: string | null } {
  if (loadError instanceof BiblePlanNotFoundError) {
    return { state: "empty", error: null };
  }

  if (loadError instanceof BiblePlanUnauthorizedError) {
    return { state: "unauthorized", error: null };
  }

  return {
    state: "error",
    error: loadError instanceof Error ? loadError.message : "Não foi possível carregar o plano bíblico."
  };
}

export default function PlanoBiblicoPage() {
  const { usuario } = useAuth();
  const [planoAtivo, setPlanoAtivo] = useState<PlanoBiblico | null>(null);
  const [diasPlano, setDiasPlano] = useState<DiaPlanoBiblico[]>([]);
  const [loading, setLoading] = useState(true);
  const [completingDayId, setCompletingDayId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<ActionNotice>(null);
  const [state, setState] = useState<PlanoViewState>("ready");

  useEffect(() => {
    async function loadInitialPlano() {
      try {
        const { plano, dias } = await fetchPlanoData();
        const next = buildScheduleState(plano, dias);
        setPlanoAtivo(next.plano);
        setDiasPlano(next.dias);
        setState("ready");
        setError(null);
      } catch (loadError) {
        const next = getPlanoErrorState(loadError);
        setPlanoAtivo(null);
        setDiasPlano([]);
        setState(next.state);
        setError(next.error);
      } finally {
        setLoading(false);
      }
    }

    void loadInitialPlano();
  }, []);

  async function retryPlano() {
    setLoading(true);
    setError(null);

    try {
      const { plano, dias } = await fetchPlanoData();
      const next = buildScheduleState(plano, dias);
      setPlanoAtivo(next.plano);
      setDiasPlano(next.dias);
      setState("ready");
    } catch (loadError) {
      const next = getPlanoErrorState(loadError);
      setPlanoAtivo(null);
      setDiasPlano([]);
      setState(next.state);
      setError(next.error);
    } finally {
      setLoading(false);
    }
  }

  async function refreshCalendar(isCurrent: () => boolean) {
    try {
      const { plano, dias } = await fetchPlanoData();
      if (!isCurrent()) return;
      const next = buildScheduleState(plano, dias);
      setPlanoAtivo(next.plano);
      setDiasPlano(next.dias);
      setActionNotice(null);
    } catch (loadError) {
      if (isCurrent() && loadError instanceof BiblePlanNotFoundError) {
        setPlanoAtivo(null);
        setDiasPlano([]);
        return;
      }
      throw loadError;
    }
  }

  async function handleToggleDay(dia: DiaPlanoBiblico) {
    if (!planoAtivo || completingDayId) {
      return;
    }

    const nextStatus: DiaPlanoBiblico["status"] = dia.status === "concluido" ? "pendente" : "concluido";
    const previousPlan = planoAtivo;
    const previousDays = diasPlano;
    const nextDays = diasPlano.map((item) => (item.id === dia.id ? { ...item, status: nextStatus } : item));
    const nextSchedule = buildScheduleState(planoAtivo, nextDays);

    setCompletingDayId(dia.id);
    setActionNotice(null);
    setPlanoAtivo(nextSchedule.plano);
    setDiasPlano(nextSchedule.dias);

    try {
      if (nextStatus === "concluido") {
        await concluirDia(dia.actionId ?? dia.id);
      } else {
        await desmarcarDia(dia.actionId ?? dia.id);
      }
    } catch (toggleError) {
      if (toggleError instanceof ApiError && toggleError.status === 409) {
        await retryPlano();
        setActionNotice({ variant: "info", message: "O plano ativo mudou. Consulte as leituras do plano atual." });
        setCompletingDayId(null);
        return;
      }
      setPlanoAtivo(previousPlan);
      setDiasPlano(previousDays);
      setActionNotice({
        variant: "error",
        message: toggleError instanceof Error ? toggleError.message : "Não foi possível atualizar a leitura."
      });
      setCompletingDayId(null);
      return;
    }

    try {
      const { plano, dias } = await fetchPlanoData();
      const reconciled = buildScheduleState(plano, dias);
      setPlanoAtivo(reconciled.plano);
      setDiasPlano(reconciled.dias);
      setActionNotice({
        variant: "success",
        message:
          nextStatus === "concluido"
            ? "Leitura concluída."
            : "Leitura desmarcada."
      });
    } catch {
      setActionNotice({
        variant: "info",
        message: "Leitura salva. Não foi possível atualizar a exibição do plano agora."
      });
    } finally {
      setCompletingDayId(null);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto grid max-w-5xl gap-6 animate-fade-in">
        <Card>
          <p className="text-sm font-bold uppercase tracking-widest text-[#C99600] dark:text-[#FFCC00]">Plano bíblico</p>
          <h1 className="mt-3 text-3xl font-black text-[var(--sp-brand)] dark:text-sky-100">Plano Bíblico</h1>
          <p className="mt-3 max-w-2xl text-gray-500 dark:text-slate-300">Carregando seu plano bíblico...</p>
          <div className="mt-6 h-2 w-full max-w-md animate-pulse rounded-full bg-slate-100 dark:bg-slate-800" />
        </Card>
      </div>
    );
  }

  if (state === "unauthorized") {
    return (
      <div className="mx-auto grid max-w-5xl gap-6 animate-fade-in">
        <Card>
          <p className="text-sm font-bold uppercase tracking-widest text-[#C99600] dark:text-[#FFCC00]">Plano bíblico</p>
          <h1 className="mt-3 text-3xl font-black text-[var(--sp-brand)] dark:text-sky-100">Acesse sua conta</h1>
          <p className="mt-3 max-w-2xl text-gray-500 dark:text-slate-300">Entre novamente para carregar seu plano bíblico personalizado.</p>
          <LinkButton href="/login" variant="primary" className="mt-6">
            Entrar
          </LinkButton>
        </Card>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="mx-auto grid max-w-5xl gap-6 animate-fade-in">
        <Card className="border-red-100 bg-red-50/60 dark:border-red-950/70 dark:bg-red-950/20">
          <p className="text-sm font-bold uppercase tracking-widest text-red-600 dark:text-red-300">Plano bíblico</p>
          <h1 className="mt-3 text-3xl font-black text-[var(--sp-brand)] dark:text-sky-100">Não foi possível carregar o plano</h1>
          <p className="mt-3 max-w-2xl text-gray-600 dark:text-slate-300">{error ?? "Tente novamente em instantes."}</p>
          <Button className="mt-6" onClick={() => void retryPlano()}>
            Tentar novamente
          </Button>
        </Card>
      </div>
    );
  }

  if (!planoAtivo) {
    return (
      <div className="mx-auto grid max-w-5xl gap-6 animate-fade-in">
        <Card>
          <p className="text-sm font-bold uppercase tracking-widest text-[#C99600] dark:text-[#FFCC00]">Plano bíblico</p>
          <h1 className="mt-3 text-3xl font-black text-[var(--sp-brand)] dark:text-sky-100">Plano Bíblico</h1>
          <p className="mt-3 max-w-2xl text-gray-500 dark:text-slate-300">Configure seu plano apenas quando desejar iniciar este módulo.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <LinkButton href="/app/plano-biblico/configurar" variant="primary">Criar plano</LinkButton>
            <LinkButton href="/app/plano-biblico/historico" variant="secondary">Histórico de planos</LinkButton>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-5 animate-fade-in sm:gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-bold uppercase tracking-widest text-[#C99600] dark:text-[#FFCC00]">Plano bíblico</p>
          <h1 className="mt-3 break-words text-3xl font-black text-[var(--sp-brand)] dark:text-sky-100">Plano bíblico de {formatPlanoDuracao(planoAtivo)}</h1>
          <p className="mt-3 text-gray-500 dark:text-slate-300">Leitura do dia, progresso e cronograma resumido.</p>
          {planoAtivo.dataInicio && (
            <p className="mt-1 text-sm text-gray-500 dark:text-slate-300">
              Início em <time dateTime={planoAtivo.dataInicio}>{planoAtivo.dataInicio.split("-").reverse().join("/")}</time>
            </p>
          )}
          <PlanEndDate date={planoAtivo.dataFimPrevista} className="mt-1 text-sm text-slate-600 dark:text-slate-300" />
        </div>
        <div className="flex max-w-full flex-wrap gap-2 sm:justify-end">
          {usuario?.id && planoAtivo.id && (
            <CalendarAdjustment key={`${usuario.id}/${planoAtivo.id}`} userId={usuario.id} planId={planoAtivo.id}
              atrasos={planoAtivo.calendarioAtrasos} refresh={refreshCalendar} manual disabled={Boolean(completingDayId)} />
          )}
          <LinkButton href="/app/plano-biblico/configurar" variant="secondary">Alterar plano</LinkButton>
          <LinkButton href="/app/plano-biblico/historico" variant="secondary">Histórico de planos</LinkButton>
        </div>
      </div>
      {actionNotice && <StatusNotice variant={actionNotice.variant}>{actionNotice.message}</StatusNotice>}
      {planoAtivo.leituraHoje ? (
        <DailyReadingCard dia={planoAtivo.leituraHoje} onToggle={completingDayId ? undefined : handleToggleDay} loading={completingDayId === planoAtivo.leituraHoje.id} />
      ) : (
        <Card>
          <h2 className="text-2xl font-black text-[var(--sp-brand)] dark:text-sky-100">
            {diasPlano.length > 0 ? "Plano concluído" : "Base bíblica indisponível"}
          </h2>
          <p className="mt-3 text-gray-500 dark:text-slate-300">
            {diasPlano.length > 0
              ? "Todas as leituras deste plano foram concluídas. Você pode consultá-las no cronograma."
              : "Não há leituras disponíveis para este plano no momento."}
          </p>
        </Card>
      )}
      <BibleProgressCard plano={planoAtivo} />
      <ScheduleTable dias={diasPlano.slice(0, 7)} onToggleDay={handleToggleDay} pendingDayId={completingDayId} />
    </div>
  );
}
