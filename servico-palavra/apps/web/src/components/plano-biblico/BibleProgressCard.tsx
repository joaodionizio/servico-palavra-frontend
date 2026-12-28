import { Progress } from "@/components/ui/Progress";
import { Card } from "@/components/ui/Card";
import { PlanEndDate } from "@/components/plano-biblico/PlanEndDate";
import { formatPlanoDuracao } from "@/lib/planoBiblico";
import { formatPercent } from "@/lib/utils";
import type { PlanoBiblico } from "@/types/planoBiblico";

export function BibleProgressCard({ plano }: { plano: PlanoBiblico }) {
  const restantes = Math.max(0, plano.totalDias - plano.diasConcluidos);
  return (
    <Card className="sp-plan-summary">
      <h2>Progresso do plano</h2>
      <p>Plano de {formatPlanoDuracao(plano)}</p>
      <Progress value={Math.max(0, Math.min(100, plano.progresso))} label="Progresso do plano bíblico" />
      <p className="sp-plan-foot">{formatPercent(plano.progresso)} · {plano.diasConcluidos} de {plano.totalDias} dias · sequência de {plano.sequencia} dias</p>
      {plano.totalDias > 0 && <p>{restantes} {restantes === 1 ? "leitura restante" : "leituras restantes"}</p>}
      <PlanEndDate date={plano.dataFimPrevista} className="sp-plan-end" />
    </Card>
  );
}
