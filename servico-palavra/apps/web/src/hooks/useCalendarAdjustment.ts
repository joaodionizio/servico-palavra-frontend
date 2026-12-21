"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ApiError, getSessionGeneration, SessionChangedError } from "@/lib/api";
import { claimCalendarOffer, getCalendarOfferSession, hasCalendarDecision, saveCalendarDecision } from "@/lib/calendarOffer";
import {
  confirmCalendarAdjustment, getCalendarStatus, simulateCalendarAdjustment,
  type CalendarAdjustmentResult, type CalendarSimulation, type CalendarStatus
} from "@/services/calendarAdjustmentService";

type Operation = { generation: number; controller: AbortController };
type NextAction = "load" | "reconcile" | "refresh";
export type CalendarStep =
  | { kind: "closed" | "status" | "simulation" | "submitting" | "reconciling" | "refreshing" }
  | { kind: "choice" | "adjust" | "keep"; simulation: CalendarSimulation; notice?: string }
  | { kind: "failure"; message: string; retry: NextAction }
  | { kind: "uncertain"; situation: CalendarStatus; canReplay: boolean }
  | { kind: "success"; message: string; refreshFailed?: boolean };

type PendingConfirmation = {
  generation: number;
  simulation: CalendarSimulation;
  request: Promise<CalendarAdjustmentResult> | null;
};

// Vive entre dashboard e plano na mesma aba. O token permanece só em memória.
const pendingConfirmations = new Map<string, PendingConfirmation>();
const automaticSimulations = new Map<string, Promise<CalendarSimulation>>();

function simulateAutomaticOffer(planId: string, requestKey: string) {
  const current = automaticSimulations.get(requestKey);
  if (current) return current;
  const request = simulateCalendarAdjustment(planId).finally(() => automaticSimulations.delete(requestKey));
  automaticSimulations.set(requestKey, request);
  return request;
}

function pendingFor(key: string, generation: number) {
  const pending = pendingConfirmations.get(key);
  if (pending && pending.generation !== generation) {
    pendingConfirmations.delete(key);
    return undefined;
  }
  return pending;
}

function hasUnknownResult(error: unknown) {
  return !(error instanceof ApiError) || error.status >= 500;
}

const refreshedNotice = "Seu calendário mudou. Confira a proposta atualizada e confirme novamente se desejar.";
const adjustedMessage = "Calendário reajustado. Suas leituras concluídas foram preservadas.";

export function useCalendarAdjustment({ userId, planId, enabled, refresh, hoje, diasEmAtraso }: {
  userId: string;
  planId: string;
  enabled: boolean;
  hoje?: string;
  diasEmAtraso?: number;
  refresh: (isCurrent: () => boolean) => Promise<void>;
}) {
  const [step, setStep] = useState<CalendarStep>({ kind: "closed" });
  const [cooldown, setCooldown] = useState<number | null>(null);
  const operation = useRef<Operation | null>(null);
  const key = `${userId}/${planId}`;

  function isCurrent(candidate: Operation) {
    return operation.current === candidate && candidate.generation === getSessionGeneration();
  }

  function begin() {
    operation.current?.controller.abort();
    const current = { generation: getSessionGeneration(), controller: new AbortController() };
    operation.current = current;
    return current;
  }

  useLayoutEffect(() => () => {
    operation.current?.controller.abort();
    operation.current = null;
  }, []);

  useEffect(() => {
    if (!cooldown) return;
    const timeout = setTimeout(() => setCooldown(null), Math.max(0, cooldown - Date.now()));
    return () => clearTimeout(timeout);
  }, [cooldown]);

  useEffect(() => {
    if (!userId || !enabled || diasEmAtraso === 0) return;
    const session = getCalendarOfferSession(userId) ?? "";
    if (!session) return;
    const generation = getSessionGeneration();
    let cancelled = false;
    function canOpen() {
      return !cancelled && !operation.current && generation === getSessionGeneration()
        && !pendingFor(key, generation)
        && !document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]');
    }

    async function offer() {
      try {
        const situation = hoje === undefined || diasEmAtraso === undefined ? await getCalendarStatus(planId) : { hoje, diasEmAtraso };
        if (!canOpen() || situation.diasEmAtraso === 0 || hasCalendarDecision(userId, planId, situation.hoje)) return;
        const simulation = await simulateAutomaticOffer(planId, `${key}/${generation}/${situation.hoje}`);
        if (!canOpen() || !simulation.temAlteracoes || simulation.situacao.diasEmAtraso === 0) return;
        if (await claimCalendarOffer(userId, planId, simulation.situacao.hoje, session, canOpen) && canOpen()) {
          setStep({ kind: "choice", simulation });
        }
      } catch {
        // A consulta em segundo plano pode falhar sem interromper o dashboard ou o plano.
      }
    }

    void offer();
    return () => { cancelled = true; };
  }, [diasEmAtraso, enabled, hoje, key, planId, userId]);

  function showFailure(error: unknown, retry: NextAction, fallback: string) {
    if (error instanceof SessionChangedError || (error instanceof ApiError && error.status === 401)) return;

    if (error instanceof ApiError && error.status === 429) {
      setCooldown(Date.now() + (error.retryAfterMs ?? 60_000));
      setStep({ kind: "failure", retry, message: "Muitas solicitações ao calendário. Aguarde para tentar novamente." });
      return;
    }

    const message = error instanceof ApiError && error.status === 404
      ? "O plano ativo mudou ou deixou de estar disponível."
      : fallback;
    setStep({ kind: "failure", message, retry });
  }

  async function refreshAfterSuccess(current: Operation, message: string) {
    setStep({ kind: "refreshing" });
    try {
      await refresh(() => isCurrent(current));
      if (isCurrent(current)) setStep({ kind: "success", message });
    } catch {
      if (isCurrent(current)) setStep({ kind: "success", message, refreshFailed: true });
    }
  }

  async function reconcile(current: Operation) {
    setStep({ kind: "reconciling" });
    try {
      const situation = await getCalendarStatus(planId);
      if (!isCurrent(current)) return;
      await refresh(() => isCurrent(current));
      if (isCurrent(current)) {
        const pending = pendingFor(key, current.generation);
        setStep({ kind: "uncertain", situation, canReplay: pending?.simulation.situacao.hoje === situation.hoje });
      }
    } catch (error) {
      if (!isCurrent(current)) return;
      if (error instanceof ApiError && error.status === 404) {
        await refresh(() => isCurrent(current)).catch(() => undefined);
        if (!isCurrent(current)) return;
      }
      showFailure(error, "reconcile", "Ainda não foi possível consultar o resultado. Confira a conexão e verifique o calendário novamente.");
    }
  }

  async function load(notice?: string) {
    const current = begin();
    setStep({ kind: "simulation" });
    const pending = pendingFor(key, current.generation);
    if (pending) {
      // Se outra tela enviou o POST, espere seu desfecho antes de ler o estado.
      try {
        if (pending.request) {
          setStep({ kind: "status" });
          await pending.request;
          if (isCurrent(current)) {
            saveCalendarDecision(userId, planId, pending.simulation.situacao.hoje, "reajustar");
            await refreshAfterSuccess(current, adjustedMessage);
          }
          return;
        }
      } catch {
        if (!isCurrent(current)) return;
      }
      if (pendingConfirmations.get(key) === pending) {
        await reconcile(current);
        return;
      }
    }

    try {
      const simulation = await simulateCalendarAdjustment(planId);
      if (isCurrent(current)) setStep({ kind: "choice", simulation, notice });
    } catch (error) {
      if (!isCurrent(current)) return;
      if (error instanceof ApiError && error.status === 404) {
        await refresh(() => isCurrent(current)).catch(() => undefined);
        if (!isCurrent(current)) return;
      }
      showFailure(error, "load", "Não foi possível carregar a proposta. Confira a conexão e tente novamente.");
    }
  }

  async function sendConfirmation(simulation: CalendarSimulation, verifying = false) {
    const token = simulation.tokenSimulacao;
    const pending = pendingFor(key, getSessionGeneration());
    if (!token || cooldown || pending?.request) return;
    const current = begin();
    const entry: PendingConfirmation = { generation: current.generation, simulation, request: null };
    pendingConfirmations.set(key, entry);
    setStep({ kind: "submitting" });
    const request = confirmCalendarAdjustment(planId, token, current.controller.signal).then(
      (result) => {
        if (pendingConfirmations.get(key) === entry) pendingConfirmations.delete(key);
        return result;
      },
      (error: unknown) => {
        if (pendingConfirmations.get(key) === entry) {
          if ((hasUnknownResult(error) || verifying) && !(error instanceof SessionChangedError)
            && !(error instanceof ApiError && [401, 404, 409].includes(error.status))) {
            entry.request = null;
          } else {
            pendingConfirmations.delete(key);
          }
        }
        throw error;
      }
    );
    entry.request = request;

    try {
      await request;
      if (!isCurrent(current)) return;
      saveCalendarDecision(userId, planId, simulation.situacao.hoje, "reajustar");
      await refreshAfterSuccess(current, adjustedMessage);
    } catch (error) {
      if (!isCurrent(current)) return;
      if (error instanceof ApiError && error.status === 409) {
        await refresh(() => isCurrent(current)).catch(() => undefined);
        if (isCurrent(current)) await load(refreshedNotice);
      } else if (error instanceof ApiError && error.status === 429) {
        showFailure(error, verifying ? "reconcile" : "load", "");
      } else if (hasUnknownResult(error) && !(error instanceof SessionChangedError)) {
        await reconcile(current);
      } else {
        showFailure(error, verifying ? "reconcile" : "load", "Não foi possível confirmar o reajuste. Confira o calendário e tente novamente.");
      }
    }
  }

  function close() {
    if (step.kind === "submitting" || step.kind === "refreshing") return;
    operation.current?.controller.abort();
    operation.current = null;
    setStep({ kind: "closed" });
  }

  function choose(kind: "adjust" | "keep") {
    if (step.kind === "choice") setStep({ ...step, kind });
  }

  function back() {
    if (step.kind === "adjust" || step.kind === "keep") setStep({ ...step, kind: "choice" });
  }

  function keep() {
    if (step.kind !== "keep") return;
    saveCalendarDecision(userId, planId, step.simulation.situacao.hoje, "manter");
    setStep({ kind: "success", message: "Calendário mantido. Você poderá reajustá-lo quando desejar." });
  }

  function confirm() {
    if (step.kind === "adjust") void sendConfirmation(step.simulation);
  }

  function verify() {
    const pending = pendingFor(key, getSessionGeneration());
    if (step.kind !== "uncertain" || !pending) return;

    if (!step.canReplay) {
      // O backend expira o token à meia-noite civil. A nova proposta exige outra confirmação.
      pendingConfirmations.delete(key);
      void load("A confirmação anterior ficou sem resposta e a data mudou. Confira o calendário atual antes de decidir.");
    } else {
      void sendConfirmation(pending.simulation, true);
    }
  }

  function retry(action: NextAction) {
    if (cooldown) return;
    if (action === "reconcile") void reconcile(begin());
    else if (action === "refresh" && step.kind === "success") void refreshAfterSuccess(begin(), step.message);
    else void load();
  }

  function open() {
    if (step.kind === "closed" && !operation.current && !cooldown) void load();
  }

  return { step, cooldown: cooldown !== null, close, choose, back, keep, confirm, verify, retry, open };
}
