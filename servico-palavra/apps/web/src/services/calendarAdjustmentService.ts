import { api } from "@/lib/api";
import type { ApiEnvelope } from "@/types/auth";

export type CalendarStatus = {
  planoId: string;
  hoje: string;
  diasEmAtraso: number;
  leiturasPendentes: number;
  dataFimPrevista: string;
  podeSimular: boolean;
};

export type CalendarSimulation = {
  situacao: CalendarStatus;
  dataFimEstimada: string;
  tokenSimulacao: string | null;
  temAlteracoes: boolean;
};

export type CalendarAdjustmentResult = {
  planoId: string;
  dataFimPrevista: string;
  diasReajustados: number;
};

function invalidCalendar(): never {
  throw new Error("A API não retornou um calendário válido.");
}

function calendarPath(planId: string) {
  return `/api/planos-biblicos/${encodeURIComponent(planId)}/calendario`;
}

function isCivilDate(date: unknown): date is string {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().startsWith(date);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function matchesPlan(data: { planoId?: string }, planId: string) {
  return typeof data.planoId === "string" && data.planoId.toLowerCase() === planId.toLowerCase();
}

function validateStatus(data: CalendarStatus, planId: string) {
  if (!data || !matchesPlan(data, planId) || !isCivilDate(data.hoje) || !isCivilDate(data.dataFimPrevista)
    || !isCount(data.diasEmAtraso) || !isCount(data.leiturasPendentes) || data.diasEmAtraso > data.leiturasPendentes
    || typeof data.podeSimular !== "boolean") invalidCalendar();
  return data;
}

export async function getCalendarStatus(planId: string) {
  const response = await api.get<ApiEnvelope<CalendarStatus>>(`${calendarPath(planId)}/atrasos`);
  return validateStatus(response.data, planId);
}

export async function simulateCalendarAdjustment(planId: string) {
  const { data } = await api.get<ApiEnvelope<CalendarSimulation>>(`${calendarPath(planId)}/simulacao`);
  if (!data) invalidCalendar();
  validateStatus(data.situacao, planId);
  if (!isCivilDate(data.dataFimEstimada) || data.temAlteracoes !== data.situacao.podeSimular
    || (data.temAlteracoes
      ? typeof data.tokenSimulacao !== "string" || !data.tokenSimulacao.trim() || data.tokenSimulacao.length > 2048
      : data.tokenSimulacao !== null)) invalidCalendar();
  return data;
}

export async function confirmCalendarAdjustment(planId: string, tokenSimulacao: string, sessionIntent: AbortSignal) {
  const { data } = await api.post<ApiEnvelope<CalendarAdjustmentResult>>(
    `${calendarPath(planId)}/reajustes`, { tokenSimulacao }, { sessionIntent }
  );
  if (!data || !matchesPlan(data, planId) || !isCivilDate(data.dataFimPrevista)
    || !isCount(data.diasReajustados)) invalidCalendar();
  return data;
}
