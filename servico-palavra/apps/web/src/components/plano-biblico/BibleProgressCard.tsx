import { Progress } from "@/components/ui/Progress";
import { Card } from "@/components/ui/Card";
import { formatPlanoDuracao } from "@/lib/planoBiblico";
import { formatPercent } from "@/lib/utils";
import type { PlanoBiblico } from "@/types/planoBiblico";

export function BibleProgressCard({ plano }: { plano: PlanoBiblico }) {
  return (
    <Card className="relative overflow-hidden">
      <h3 className="text-xl font-black text-[var(--sp-brand)] sm:text-2xl dark:text-sky-100">Plano bíblico de {formatPlanoDuracao(plano)}</h3>
      <p className="mt-2 text-xs font-bold uppercase tracking-wider text-gray-500 sm:text-sm dark:text-slate-300">Duração de {formatPlanoDuracao(plano)}</p>
      <div className="mt-6"><Progress value={plano.progresso} label="Progresso do plano bíblico" /></div>
      <p className="mt-3 text-xs font-bold uppercase tracking-wider text-gray-500 sm:text-sm dark:text-slate-300">
        {formatPercent(plano.progresso)} · {plano.diasConcluidos} de {plano.totalDias} dias · sequência de {plano.sequencia} dias
      </p>
    </Card>
  );
}
