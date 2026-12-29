"use client";

import { useEffect, useState } from "react";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { StatusNotice } from "@/components/ui/StatusNotice";
import { ApiError } from "@/lib/api";
import { PlanEndDate } from "@/components/plano-biblico/PlanEndDate";
import { MonthlySchedule } from "@/components/plano-biblico/MonthlySchedule";
import { BiblePlanNotFoundError, BiblePlanUnauthorizedError, concluirDia, desmarcarDia, getCronogramaAtivo } from "@/services/biblePlanService";
import type { DiaPlanoBiblico } from "@/types/planoBiblico";

type CronogramaViewState = "ready" | "empty" | "unauthorized" | "error";
type ActionNotice = { variant: "success" | "error" | "info"; message: string } | null;

function ScheduleHeading({ date }: { date?: string }) {
  return <>
    <LinkButton href="/app/plano-biblico" variant="ghost" className="sp-schedule-back"><Icon name="right" /> Plano bíblico</LinkButton>
    <section className="schedule-stage relative mx-auto overflow-hidden rounded-[var(--sp-radius-hero)] bg-[#FFCC00] px-6 py-10 text-left sm:px-8 sm:py-12 md:px-14 md:py-16 lg:py-20 dark:bg-[#EAB308]">
      <div className="schedule-orbit" aria-hidden="true" />
      <div className="relative z-10 max-w-3xl">
        <p className="text-xs font-black uppercase tracking-[0.3em] text-[#003A70]/70 sm:text-sm sm:tracking-[0.45em]">Visão geral do percurso</p>
        <h1 className="mt-4 break-words text-4xl font-black tracking-[-.055em] text-[#003A70] sm:mt-5 sm:text-5xl md:text-6xl lg:text-7xl">Cronograma Completo</h1>
        <p className="mt-4 max-w-2xl text-base font-medium leading-relaxed text-[#003A70]/80 sm:mt-5 sm:text-lg">
          Consulte as principais leituras e fases do plano organizadas por mês. A leitura diária detalhada continua disponível na aba Plano.
        </p>
        <PlanEndDate date={date} className="mt-3 text-sm text-[#003A70]" />
      </div>
    </section>
  </>;
}

async function fetchCronogramaSchedule() {
  const { plano, dias } = await getCronogramaAtivo();
  return { dias, dataFimPrevista: plano.dataFimPrevista };
}

function getCronogramaErrorState(loadError: unknown): { state: CronogramaViewState; error: string | null } {
  if (loadError instanceof BiblePlanNotFoundError) {
    return { state: "empty", error: null };
  }

  if (loadError instanceof BiblePlanUnauthorizedError) {
    return { state: "unauthorized", error: null };
  }

  return {
    state: "error",
    error: loadError instanceof Error ? loadError.message : "Não foi possível carregar o cronograma."
  };
}

export default function CronogramaPage() {
  const [schedule, setSchedule] = useState<Awaited<ReturnType<typeof fetchCronogramaSchedule>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [state, setState] = useState<CronogramaViewState>("ready");
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<ActionNotice>(null);
  const [pendingDayId, setPendingDayId] = useState<string | null>(null);

  useEffect(() => {
    async function loadInitialCronograma() {
      try {
        const schedule = await fetchCronogramaSchedule();
        setSchedule(schedule);
        setState("ready");
        setError(null);
      } catch (loadError) {
        const next = getCronogramaErrorState(loadError);
        setSchedule(null);
        setState(next.state);
        setError(next.error);
      } finally {
        setLoading(false);
      }
    }

    void loadInitialCronograma();
  }, []);

  async function retryCronograma() {
    setLoading(true);
    setError(null);

    try {
      const schedule = await fetchCronogramaSchedule();
      setSchedule(schedule);
      setState("ready");
    } catch (loadError) {
      const next = getCronogramaErrorState(loadError);
      setSchedule(null);
      setState(next.state);
      setError(next.error);
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleDay(dia: DiaPlanoBiblico) {
    if (!schedule || pendingDayId) return;
    const nextStatus: DiaPlanoBiblico["status"] = dia.status === "concluido" ? "pendente" : "concluido";
    const previous = schedule;
    const nextDays = schedule.dias.map((item) => (item.id === dia.id ? { ...item, status: nextStatus } : item));

    setPendingDayId(dia.id);
    setActionNotice(null);
    setSchedule({ ...schedule, dias: nextDays });

    try {
      if (nextStatus === "concluido") {
        await concluirDia(dia.actionId ?? dia.id);
      } else {
        await desmarcarDia(dia.actionId ?? dia.id);
      }
    } catch (toggleError) {
      if (toggleError instanceof ApiError && toggleError.status === 409) {
        await retryCronograma();
        setActionNotice({ variant: "info", message: "O plano ativo mudou. Consulte as leituras do plano atual." });
        setPendingDayId(null);
        return;
      }
      setSchedule(previous);
      setActionNotice({
        variant: "error",
        message: toggleError instanceof Error ? toggleError.message : "Não foi possível atualizar a leitura."
      });
      setPendingDayId(null);
      return;
    }

    try {
      const schedule = await fetchCronogramaSchedule();
      setSchedule(schedule);
      setActionNotice({
        variant: "success",
        message: nextStatus === "concluido" ? "Leitura concluída." : "Leitura desmarcada."
      });
    } catch {
      setActionNotice({
        variant: "info",
        message: "Leitura salva. Não foi possível atualizar a exibição do cronograma agora."
      });
    } finally {
      setPendingDayId(null);
    }
  }

  if (loading) {
    return (
      <div className="sp-schedule-page mx-auto max-w-6xl space-y-7 sm:space-y-10 lg:space-y-12">
        <ScheduleHeading />
        <div role="status" aria-label="Carregando dias do seu plano" className="sp-loading-list">
          <div className="sp-skeleton sp-skeleton-line" aria-hidden="true" />
          <div className="sp-skeleton sp-skeleton-hero" aria-hidden="true" />
        </div>
      </div>
    );
  }

  if (state === "unauthorized") {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <Card>
          <p className="text-sm font-bold uppercase tracking-widest text-[#C99600] dark:text-[#FFCC00]">Cronograma</p>
          <h1 className="mt-3 text-3xl font-black text-[var(--sp-brand)] dark:text-sky-100">Acesse sua conta</h1>
          <p className="mt-2 text-gray-500 dark:text-slate-300">Entre novamente para ver o cronograma do plano bíblico.</p>
          <LinkButton href="/login" variant="primary" className="mt-6">
            Entrar
          </LinkButton>
        </Card>
      </div>
    );
  }

  if (state === "empty") {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <Card>
          <p className="text-sm font-bold uppercase tracking-widest text-[#C99600] dark:text-[#FFCC00]">Cronograma</p>
          <h1 className="mt-3 text-3xl font-black text-[var(--sp-brand)] dark:text-sky-100">Nenhum plano ativo</h1>
          <p className="mt-2 text-gray-500 dark:text-slate-300">Crie um plano bíblico para visualizar o cronograma real de leituras.</p>
          <LinkButton href="/app/plano-biblico/configurar" variant="primary" className="mt-6">
            Criar plano
          </LinkButton>
        </Card>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <Card className="border-red-100 bg-red-50/60 dark:border-red-950/70 dark:bg-red-950/20">
          <p className="text-sm font-bold uppercase tracking-widest text-red-600 dark:text-red-300">Cronograma</p>
          <h1 className="mt-3 text-3xl font-black text-[var(--sp-brand)] dark:text-sky-100">Não foi possível carregar o cronograma</h1>
          <p className="mt-2 text-gray-600 dark:text-slate-300">{error ?? "Tente novamente em instantes."}</p>
          <Button className="mt-6" onClick={() => void retryCronograma()}>
            Tentar novamente
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="sp-schedule-page mx-auto max-w-6xl space-y-7 sm:space-y-10 lg:space-y-12">
      <ScheduleHeading date={schedule?.dataFimPrevista} />
      {actionNotice && <StatusNotice variant={actionNotice.variant}>{actionNotice.message}</StatusNotice>}
      <MonthlySchedule dias={schedule?.dias ?? []} onToggleDay={handleToggleDay} pendingDayId={pendingDayId} />
    </div>
  );
}
