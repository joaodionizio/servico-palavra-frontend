type Decision = "manter" | "reajustar";

const prefix = "servico-palavra:calendario:v1";

function offerKey(userId: string) {
  return `${prefix}:oferta:${userId}`;
}

function sessionKey(userId: string) {
  return `${prefix}:sessao:${userId}`;
}

function decisionKey(userId: string, planId: string) {
  return `${prefix}:decisao:${userId}:${planId}`;
}

export function getCalendarOfferSession(userId: string) {
  try {
    const session = localStorage.getItem(sessionKey(userId)) ?? "1";
    const storage = navigator.locks ? localStorage : sessionStorage;
    return storage.getItem(offerKey(userId)) === session ? null : session;
  } catch {
    return null;
  }
}

export function hasCalendarDecision(userId: string, planId: string, today: string) {
  try {
    return localStorage.getItem(decisionKey(userId, planId))?.startsWith(`${today}:`) ?? false;
  } catch {
    return false;
  }
}

export async function claimCalendarOffer(
  userId: string, planId: string, today: string, session: string, canOpen: () => boolean
) {
  try {
    const locks = navigator.locks;
    function claim() {
      if (!canOpen() || getCalendarOfferSession(userId) !== session || hasCalendarDecision(userId, planId, today)) return false;
      (locks ? localStorage : sessionStorage).setItem(offerKey(userId), session);
      return true;
    }

    return locks ? await locks.request(offerKey(userId), claim) : claim();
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

export function resetCalendarOffer(userId: string) {
  if (!userId) return;
  try {
    // A sessão da oferta muda sem aguardar um lock retido em outra aba.
    // Uma aba da sessão anterior pode gravar seu marcador antigo sem consumir a nova sessão.
    localStorage.setItem(sessionKey(userId), globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`);
  } catch {
    // A autenticação não depende da disponibilidade do armazenamento.
  }
}
