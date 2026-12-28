"use client";

import { useEffect, useRef, useState } from "react";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StatusNotice } from "@/components/ui/StatusNotice";
import { CalendarAdjustment } from "@/components/plano-biblico/CalendarAdjustment";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api";
import { formatDataCivil } from "@/lib/planoBiblico";
import { BibleProgressCard } from "@/components/plano-biblico/BibleProgressCard";
import { ReadingHero } from "@/components/plano-biblico/ReadingHero";
import { UpcomingReadings } from "@/components/plano-biblico/UpcomingReadings";
import { PageHeading } from "@/components/ui/PageHeading";
import { Icon } from "@/components/ui/Icon";
import {
  BiblePlanNotFoundError,
  BiblePlanUnauthorizedError,
  concluirDia,
  desmarcarDia,
  getResumoPlanoAtivo
} from "@/services/biblePlanService";
import type { DiaPlanoBiblico, PlanoBiblico } from "@/types/planoBiblico";

type PlanoViewState = "ready" | "empty" | "unauthorized" | "error";
type ActionNotice = { variant: "success" | "error" | "info"; message: string } | null;

async function fetchPlanoData() {
  return getResumoPlanoAtivo();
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
  const [undoDay, setUndoDay] = useState<DiaPlanoBiblico | null>(null);
  const actionPending = useRef(false);
  const [state, setState] = useState<PlanoViewState>("ready");

  useEffect(() => {
    async function loadInitialPlano() {
      try {
        const { plano, dias } = await fetchPlanoData();
        setPlanoAtivo(plano);
        setDiasPlano(dias);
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
      setPlanoAtivo(plano);
      setDiasPlano(dias);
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
      setPlanoAtivo(plano);
      setDiasPlano(dias);
      setActionNotice(null);
      setUndoDay(null);
    } catch (loadError) {
      if (isCurrent() && loadError instanceof BiblePlanNotFoundError) {
        setPlanoAtivo(null);
        setDiasPlano([]);
        return;
      }
      throw loadError;
    }
  }

  async function handleToggleDay(dia: DiaPlanoBiblico, undo = false) {
    if (!planoAtivo || actionPending.current) {
      return;
    }

    const nextStatus: DiaPlanoBiblico["status"] = dia.status === "concluido" ? "pendente" : "concluido";
    const previousPlan = planoAtivo;
    const previousDays = diasPlano;
    const nextDays = diasPlano.map((item) => (item.id === dia.id ? { ...item, status: nextStatus } : item));
    const completed = Math.max(0, Math.min(planoAtivo.totalDias,
      planoAtivo.diasConcluidos + (nextStatus === "concluido" ? 1 : -1)));
    const firstPending = nextDays.findIndex(d => d.status === "pendente");
    const previousNext = planoAtivo.leituraHoje?.id === dia.id ? undefined : planoAtivo.leituraHoje;
    const nextPlan = { ...planoAtivo, diasConcluidos: completed,
      progresso: planoAtivo.totalDias ? 100 * completed / planoAtivo.totalDias : 0,
      sequencia: firstPending >= 0 ? firstPending : Math.min(planoAtivo.totalDias,
        planoAtivo.sequencia + (nextStatus === "concluido" ? 1 : 0)),
      leituraHoje: nextDays.find(d => d.status === "pendente") ?? previousNext };

    actionPending.current = true;
    setCompletingDayId(dia.id);
    setActionNotice(null);
    setUndoDay(null);
    setPlanoAtivo(nextPlan);
    setDiasPlano(nextDays);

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
        actionPending.current = false;
        setCompletingDayId(null);
        return;
      }
      setPlanoAtivo(previousPlan);
      setDiasPlano(previousDays);
      setActionNotice({
        variant: "error",
        message: toggleError instanceof Error ? toggleError.message : "Não foi possível atualizar a leitura."
      });
      actionPending.current = false;
      setCompletingDayId(null);
      return;
    }

    try {
      const { plano, dias } = await fetchPlanoData();
      setPlanoAtivo(plano);
      setDiasPlano(dias);
      const savedDay = dias.find(item => item.id === dia.id);
      if (!undo && savedDay && savedDay.status === nextStatus) setUndoDay(savedDay);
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
      actionPending.current = false;
      setCompletingDayId(null);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto grid max-w-5xl gap-6">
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
      <div className="mx-auto grid max-w-5xl gap-6">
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
      <div className="mx-auto grid max-w-5xl gap-6">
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
      <div className="mx-auto grid max-w-5xl gap-6">
        <Card>
          <p className="text-sm font-bold uppercase tracking-widest text-[#C99600] dark:text-[#FFCC00]">Plano bíblico</p>
          <h1 className="mt-3 text-3xl font-black text-[var(--sp-brand)] dark:text-sky-100">Comece seu plano bíblico</h1>
          <p className="mt-3 max-w-2xl text-gray-500 dark:text-slate-300">Configure seu plano quando desejar iniciar a leitura.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <LinkButton href="/app/plano-biblico/configurar" variant="primary">Criar plano</LinkButton>
            <LinkButton href="/app/plano-biblico/historico" variant="secondary">Histórico de planos</LinkButton>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="sp-plan-page">
      <PageHeading eyebrow="Plano bíblico" title="Seu plano" description="Acompanhe suas leituras e continue de onde parou."
        detail={planoAtivo.dataInicio ? <>Início em <time dateTime={planoAtivo.dataInicio}>{formatDataCivil(planoAtivo.dataInicio)}</time></> : undefined} />
      {actionNotice && <StatusNotice variant={actionNotice.variant}>
        <span>{actionNotice.message}</span>
        {undoDay && <button type="button" className="sp-undo" disabled={Boolean(completingDayId)} onClick={() => void handleToggleDay(undoDay, true)}>Desfazer</button>}
      </StatusNotice>}
      <div className="sp-dashboard-grid">
        <div className="sp-dashboard-primary">
          {planoAtivo.leituraHoje ? (
            <ReadingHero dia={planoAtivo.leituraHoje} totalDias={planoAtivo.totalDias} action={
              <Button variant="gold" onClick={() => void handleToggleDay(planoAtivo.leituraHoje!)}
                disabled={Boolean(completingDayId)} loading={completingDayId === planoAtivo.leituraHoje.id} loadingLabel="Salvando">
                {planoAtivo.leituraHoje.status === "concluido" ? "Desmarcar leitura" : "Marcar como concluído"} <Icon name="check" />
              </Button>
            } />
          ) : (
            <Card>
              <h2 className="text-2xl font-bold">{planoAtivo.diasConcluidos < planoAtivo.totalDias ? "Próxima leitura indisponível" : planoAtivo.totalDias > 0 ? "Plano concluído" : "Base bíblica indisponível"}</h2>
              <p className="mt-3">{planoAtivo.diasConcluidos < planoAtivo.totalDias ? "Atualize os dados para consultar a próxima leitura." : planoAtivo.totalDias > 0 ? "Todas as leituras deste plano foram concluídas. Você pode consultá-las no cronograma." : "Não há leituras disponíveis para este plano no momento."}</p>
              {planoAtivo.diasConcluidos < planoAtivo.totalDias && <Button className="mt-4" variant="secondary" onClick={() => void retryPlano()}>Atualizar plano</Button>}
            </Card>
          )}
          <BibleProgressCard plano={planoAtivo} />
          <Card className="sp-schedule-links">
            <h2>Seu cronograma</h2>
            <LinkButton href="/app/cronograma" variant="ghost"><Icon name="calendar" /> Cronograma completo <Icon name="right" /></LinkButton>
            <LinkButton href="/app/plano-biblico/configurar" variant="ghost"><Icon name="book" /> Alterar plano <Icon name="right" /></LinkButton>
            <LinkButton href="/app/plano-biblico/historico" variant="ghost"><Icon name="calendar" /> Histórico de planos <Icon name="right" /></LinkButton>
            {usuario?.id && planoAtivo.id && <CalendarAdjustment key={`${usuario.id}/${planoAtivo.id}`} userId={usuario.id} planId={planoAtivo.id}
              atrasos={planoAtivo.calendarioAtrasos} refresh={refreshCalendar} manual disabled={Boolean(completingDayId)} />}
          </Card>
        </div>
        <aside className="sp-dashboard-side" aria-label="Leituras do plano">
          <UpcomingReadings dias={diasPlano.slice(0, 7)} todayId={planoAtivo.leituraHoje?.id} onToggle={dia => void handleToggleDay(dia)} pendingId={completingDayId} />
        </aside>
      </div>
    </div>
  );
}
