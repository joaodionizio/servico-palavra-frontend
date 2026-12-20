// Ephemeral, same-tab state. Never written to browser storage or URLs.
let nextEmail = "";
let offerTimer: ReturnType<typeof setTimeout> | undefined;
const cooldowns = new Map<string, number>();
export const RECOVERY_COOLDOWN_MS = 5 * 60 * 1000;

export function offerRecoveryEmail(email: string) {
  nextEmail = email.trim();
  clearTimeout(offerTimer);
  offerTimer = setTimeout(() => { nextEmail = ""; }, 30_000);
}

export function takeRecoveryEmail() {
  const email = nextEmail;
  nextEmail = "";
  clearTimeout(offerTimer);
  return email;
}

export function recoveryCooldownUntil(email: string) {
  const key = email.trim().toLowerCase();
  const until = cooldowns.get(key) ?? 0;
  if (until <= Date.now()) {
    cooldowns.delete(key);
    return 0;
  }
  return until;
}

export function markRecoveryAttempt(email: string) {
  const now = Date.now();
  for (const [key, until] of cooldowns) if (until <= now) cooldowns.delete(key);
  const key = email.trim().toLowerCase();
  const until = now + RECOVERY_COOLDOWN_MS;
  cooldowns.set(key, until);
  setTimeout(() => { if (cooldowns.get(key) === until) cooldowns.delete(key); }, RECOVERY_COOLDOWN_MS);
}
