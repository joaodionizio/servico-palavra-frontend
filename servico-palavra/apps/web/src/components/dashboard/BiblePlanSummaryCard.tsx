import { Progress } from "@/components/ui/Progress";
import { PlanEndDate } from "@/components/plano-biblico/PlanEndDate";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { formatPlanoDuracao } from "@/lib/planoBiblico";
import type { DiaPlanoBiblico, PlanoBiblico } from "@/types/planoBiblico";

export function BiblePlanSummaryCard({ plano, leituraHoje, loading = false, message }: {
  plano?: PlanoBiblico | null; leituraHoje?: DiaPlanoBiblico | null; loading?: boolean; message?: string;
}) {
  if (loading) return <Card className="sp-plan-summary" role="status" aria-label="Carregando progresso"><div className="sp-skeleton sp-skeleton-line" /><div className="sp-skeleton sp-skeleton-bar" /></Card>;
  if (!plano) return <Card className="sp-plan-summary"><p className="sp-card-kicker">Plano bíblico</p><h2>Comece seu plano bíblico</h2><p>{message ?? "Configure seu plano quando desejar iniciar a leitura."}</p>
    <LinkButton href="/app/plano-biblico" variant="secondary">Ver plano <Icon name="right" /></LinkButton></Card>;

  const progress = Math.max(0, Math.min(100, plano.progresso));
  const restantes = Math.max(0, plano.totalDias - plano.diasConcluidos);
  const dailyReading = plano.leituraHoje ?? leituraHoje;
  return (
    <Card className="sp-plan-summary">
      <p className="sp-card-kicker">Plano bíblico</p>
      <h2>Progresso do plano</h2>
      <p>Plano de {formatPlanoDuracao(plano)}</p>
      <p>{plano.totalDias > 0 && plano.diasConcluidos >= plano.totalDias ? "Todas as leituras deste plano foram concluídas. Você pode consultá-las no cronograma." : dailyReading ? `Próxima leitura: ${dailyReading.leitura}` : "Consulte seu cronograma quando desejar."}</p>
      <PlanEndDate date={plano.dataFimPrevista} className="sp-plan-end" />
      <Progress value={progress} label="Progresso do plano bíblico" />
      <div className="sp-plan-foot"><span>{Math.round(progress)}% concluído</span>{plano.totalDias > 0 && <span>{restantes} {restantes === 1 ? "leitura restante" : "leituras restantes"}</span>}</div>
      <LinkButton href="/app/plano-biblico" variant="secondary">Ver plano</LinkButton>
    </Card>
  );
}
