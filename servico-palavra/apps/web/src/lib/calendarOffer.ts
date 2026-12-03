type Decision = "manter" | "reajustar";

const prefix = "servico-palavra:calendario:v1";

function offerKey(userId: string) {
  return `${prefix}:oferta:${userId}`;
}

function decisionKey(userId: string, planId: string) {
  return `${prefix}:decisao:${userId}:${planId}`;
}

export function canCheckCalendarOffer(userId: string) {
  try {
    return Boolean(navigator.locks) && !localStorage.getItem(offerKey(userId));
  } catch {
    return false;
  }
}

export function hasCalendarDecision(userId: string, planId: string, today: string) {
  try {
    return localStorage.getItem(decisionKey(userId, planId))?.startsWith(`${today}:`) ?? false;
  } catch {
    return false;
  }
}

export async function claimCalendarOffer(userId: string, planId: string, today: string, canOpen: () => boolean) {
  try {
    if (!navigator.locks) return false;
    return await navigator.locks.request(offerKey(userId), () => {
      if (!canOpen() || !canCheckCalendarOffer(userId) || hasCalendarDecision(userId, planId, today)) return false;
      localStorage.setItem(offerKey(userId), "1");
      return true;
    });
  } catch {
    return false;
  }
}

export function saveCalendarDecision(userId: string, planId: string, today: string, decision: Decision) {
  try {
    localStorage.setItem(decisionKey(userId, planId), `${today}:${decision}`);
  } catch {
    // O reajuste manual deve continuar disponível em navegadores sem armazenamento.
  }
}

export async function resetCalendarOffer(userId: string) {
  if (!userId) return;
  try {
    if (navigator.locks) await navigator.locks.request(offerKey(userId), () => localStorage.removeItem(offerKey(userId)));
  } catch {
    // A autenticação não depende da disponibilidade do armazenamento.
  }
}
