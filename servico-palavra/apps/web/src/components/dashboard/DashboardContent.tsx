"use client";

import { useEffect, useState } from "react";
import { BiblePlanSummaryCard } from "@/components/dashboard/BiblePlanSummaryCard";
import { ContinueWatchingCard } from "@/components/dashboard/ContinueWatchingCard";
import { ReadingHero } from "@/components/plano-biblico/ReadingHero";
import { Icon } from "@/components/ui/Icon";
import { CalendarAdjustment } from "@/components/plano-biblico/CalendarAdjustment";
import { useAuth } from "@/hooks/useAuth";
import { ContentCard } from "@/components/conteudos/ContentCard";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ApiError } from "@/lib/api";
import { getDashboardMe } from "@/services/dashboardService";
import type { DashboardMe } from "@/types/dashboard";

type DashboardState =
  | { status: "loading"; data: null; message?: never }
  | { status: "ready"; data: DashboardMe; message?: never }
  | { status: "error"; data: null; message: string };

function getDashboardErrorMessage(error: unknown) {
  return error instanceof ApiError && error.status === 401
    ? "Entre novamente para consultar seu dashboard."
    : "A API não respondeu como esperado. Suas formações continuam preservadas.";
}

function DashboardHeading({ name }: { name?: string }) {
  return (
    <header className="sp-page-heading sp-greeting">
      <p className="sp-eyebrow"><time>{new Intl.DateTimeFormat("pt-BR", { dateStyle: "full" }).format(new Date())}</time></p>
      <h1 className="sp-display-title">Olá, {name?.trim().split(/\s+/)[0] || "visitante"}.</h1>
      <p className="sp-heading-description">Continue sua caminhada na Palavra.</p>
    </header>
  );
}

function DashboardLoading({ name }: { name?: string }) {
  return (
    <div className="sp-dashboard sp-dashboard-skeleton" role="status" aria-label="Carregando sua jornada">
      <DashboardHeading name={name} />
      <div className="sp-dashboard-grid" aria-hidden="true">
        <div className="sp-skeleton sp-skeleton-hero" />
        <div className="sp-skeleton-card"><div className="sp-skeleton sp-skeleton-line" /><div className="sp-skeleton sp-skeleton-bar" /></div>
        <div className="sp-skeleton-card"><div className="sp-skeleton sp-skeleton-line" /><div className="sp-skeleton sp-skeleton-bar" /></div>
      </div>
    </div>
  );
}

function DashboardError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mx-auto max-w-6xl">
      <Card className="border-red-100 bg-red-50/60 dark:border-red-950/70 dark:bg-red-950/20">
        <p className="text-sm font-bold uppercase tracking-wider text-red-600 dark:text-red-300">Dashboard indisponível</p>
        <h2 className="mt-3 text-2xl font-black text-[var(--sp-brand)] dark:text-sky-100">Não foi possível carregar sua jornada agora</h2>
        <p className="mt-2 text-gray-600 dark:text-slate-300">{message}</p>
        <Button type="button" onClick={onRetry} className="mt-6">
          Tentar novamente
        </Button>
      </Card>
    </div>
  );
}

export function DashboardContent() {
  const { usuario } = useAuth();
  const [state, setState] = useState<DashboardState>({ status: "loading", data: null });

  useEffect(() => {
    async function loadInitialDashboard() {
      try {
        const data = await getDashboardMe();
        setState({ status: "ready", data });
      } catch (error) {
        setState({ status: "error", data: null, message: getDashboardErrorMessage(error) });
      }
    }

    void loadInitialDashboard();
  }, []);

  async function retryDashboard() {
    setState({ status: "loading", data: null });

    try {
      const data = await getDashboardMe();
      setState({ status: "ready", data });
    } catch (error) {
      setState({ status: "error", data: null, message: getDashboardErrorMessage(error) });
    }
  }

  async function refreshCalendar(isCurrent: () => boolean) {
    const data = await getDashboardMe();
    if (isCurrent()) setState({ status: "ready", data });
  }

  if (state.status === "loading") {
    return <DashboardLoading name={usuario?.nome} />;
  }

  if (state.status === "error") {
    return <DashboardError message={state.message} onRetry={() => void retryDashboard()} />;
  }

  const dashboard = state.data;
  const continuingContent = dashboard.conteudosComProgresso[0];
  const recentFormations = dashboard.formacoesRecentes.slice(0, 3);
  const favoriteContent = dashboard.favoritosRecentes.slice(0, 2);
  const recommendedContent = dashboard.formacoesRecentes.slice(0, 2);
  const plan = dashboard.planoBiblicoAtivo
    ? {
        ...dashboard.planoBiblicoAtivo,
        leituraHoje: dashboard.planoBiblicoAtivo.leituraHoje ?? dashboard.leituraHoje ?? undefined
      }
    : null;

  const today = plan?.leituraHoje ?? dashboard.leituraHoje;

  return (
    <div className="sp-dashboard">
      {usuario?.id && plan?.id && (
        <CalendarAdjustment key={`${usuario.id}/${plan.id}`} userId={usuario.id} planId={plan.id} atrasos={plan.calendarioAtrasos} refresh={refreshCalendar} />
      )}
      <DashboardHeading name={usuario?.nome} />
      <div className="sp-dashboard-grid">
          {today && plan ? (
            <ReadingHero dia={today} totalDias={plan.totalDias} action={
              <LinkButton href="/app/plano-biblico" variant="gold">{today.status === "concluido" ? "Consultar leitura de hoje" : "Abrir leitura de hoje"} <Icon name="arrow" /></LinkButton>
            } />
          ) : (
            <Card className="sp-empty-plan">
              <h2>Configure quando desejar</h2>
              <p>O plano bíblico fica disponível como apoio complementar à sua formação.</p>
              <LinkButton href="/app/plano-biblico" variant="gold">Abrir plano <Icon name="arrow" /></LinkButton>
            </Card>
          )}
        <aside className="sp-dashboard-side" aria-label="Resumo da jornada">
          <BiblePlanSummaryCard plano={plan} leituraHoje={dashboard.leituraHoje} />
          <div className="sp-stat-pair">
            <div><span><Icon name="play" /></span><strong>{dashboard.conteudosComProgresso.length}</strong><small><b>{continuingContent ? "Em andamento" : "Continuar"}</b><br />{continuingContent?.titulo ?? "Nada em andamento"}</small></div>
            <div><span><Icon name="check" /></span><strong>{dashboard.estatisticas.totalConteudosConcluidos}</strong><small><b>Concluídas</b><br />Conteúdos finalizados</small></div>
            <div><span><Icon name="heart" /></span><strong>{dashboard.estatisticas.totalFavoritos}</strong><small><b>Favoritos</b><br />Separados para rever</small></div>
          </div>
          <Card className="sp-schedule-links">
            <h2>Seu cronograma</h2>
            <LinkButton href="/app/cronograma" variant="ghost"><Icon name="calendar" /> Cronograma completo <Icon name="right" /></LinkButton>
            <LinkButton href="/app/plano-biblico/configurar" variant="ghost"><Icon name="book" /> {plan ? "Alterar plano" : "Criar plano"} <Icon name="right" /></LinkButton>
          </Card>
        </aside>
          <section className="sp-dashboard-section">
            {continuingContent ? <ContinueWatchingCard conteudo={continuingContent} /> : (
              <Card><h3>Nenhuma formação em andamento.</h3><LinkButton href="/app/formacoes" variant="secondary" className="mt-3">Ver formações</LinkButton></Card>
            )}
          </section>
          <section className="sp-dashboard-section">
            <div className="sp-section-heading"><h2>Formações recentes</h2><LinkButton href="/app/formacoes" variant="ghost">Ver todas <Icon name="right" /></LinkButton></div>
            {recentFormations.length ? <div className="sp-content-grid">{recentFormations.map(conteudo => <ContentCard key={conteudo.id} conteudo={conteudo} />)}</div> :
              <Card><p>Quando houver formações publicadas, elas aparecerão aqui para você começar.</p></Card>}
          </section>

      </div>
      <section className="sp-dashboard-extra">
        <Card>
          <p className="sp-card-kicker">Favoritos</p><div className="sp-section-heading"><h2>Para rever</h2></div>
          {favoriteContent.length ? <ul className="sp-favorite-list">{favoriteContent.map(conteudo => <li key={conteudo.id}>
            <strong>{conteudo.titulo}</strong>
          </li>)}</ul> : <p>Favorite formações para montar uma lista de revisão pessoal.</p>}
          <LinkButton href="/app/favoritos" variant="secondary">Abrir favoritos <Icon name="right" /></LinkButton>
        </Card>
        <section className="sp-dashboard-section">
          <p className="sp-card-kicker">Recomendados</p><div className="sp-section-heading"><h2>Conteúdos para hoje</h2></div>
          <p className="sp-heading-description">Selecionados a partir das formações disponíveis.</p>
          {recommendedContent.length ? <div className="sp-content-grid">{recommendedContent.map(conteudo => <ContentCard key={conteudo.id} conteudo={conteudo} />)}</div> :
            <Card><p>Publique formações no admin para alimentar esta área.</p></Card>}
        </section>
      </section>
    </div>
  );
}
