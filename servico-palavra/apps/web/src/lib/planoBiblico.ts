import type { CalendarioAtrasosResumo, PlanoBiblico } from "@/types/planoBiblico";

type PlanoComDuracao = Pick<PlanoBiblico, "duracaoAnos" | "duracaoMeses" | "totalDias">;

function formatQuantidade(quantidade: number, singular: string, plural: string) {
  return `${quantidade} ${quantidade === 1 ? singular : plural}`;
}

export function formatPlanoDuracao(plano: PlanoComDuracao) {
  const anos = Math.max(0, Math.floor(plano.duracaoAnos || 0));
  const meses = Math.max(0, Math.floor(plano.duracaoMeses || 0));
  const totalMeses = anos * 12 + meses;
  const mesesCalculados = totalMeses > 0 ? totalMeses : Math.max(0, Math.round((plano.totalDias || 0) / 30));

  if (mesesCalculados < 12) {
    return formatQuantidade(mesesCalculados, "mês", "meses");
  }

  const anosFormatados = Math.floor(mesesCalculados / 12);
  const mesesRestantes = mesesCalculados % 12;
  const textoAnos = formatQuantidade(anosFormatados, "ano", "anos");

  return mesesRestantes > 0 ? `${textoAnos} e ${formatQuantidade(mesesRestantes, "mês", "meses")}` : textoAnos;
}

export function formatDataCivil(data: string) {
  return data.split("-").reverse().join("/");
}

export function diferencaEmDiasCivis(inicio: string, fim: string) {
  const utcMidnight = (data: string) => Date.parse(`${data}T00:00:00Z`);
  return (utcMidnight(fim) - utcMidnight(inicio)) / 86_400_000;
}

export function readCalendarioAtrasos(value: unknown): CalendarioAtrasosResumo | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { hoje, diasEmAtraso } = value as Record<string, unknown>;
  if (typeof hoje !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(hoje) ||
    typeof diasEmAtraso !== "number" || !Number.isSafeInteger(diasEmAtraso) || diasEmAtraso < 0) return undefined;
  return { hoje, diasEmAtraso };
}
