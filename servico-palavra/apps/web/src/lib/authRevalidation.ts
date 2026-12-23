import { ApiError, MaintenanceError, SessionChangedError } from "@/lib/api";

export type RevalidationFailureKind = "forbidden" | "rate-limited" | "unavailable" | "timeout" | "network" | "invalid" | "cancelled" | "maintenance";

export type RevalidationFailure = {
  kind: RevalidationFailureKind;
  retryAt?: number;
};

// Allow a sleeping backend to start. The proxy has its own shorter deadline.
export const REVALIDATION_TIMEOUT_MS = 100_000;
const RETRY_BACKOFF_MS = 750;
const MAX_AUTOMATIC_RETRY_WAIT_MS = 2_000;
const RATE_LIMIT_FALLBACK_MS = 5_000;

export class InvalidSessionResponseError extends Error {
  constructor() {
    super("Resposta de sessão inválida.");
    this.name = "InvalidSessionResponseError";
  }
}

class RevalidationTimeoutError extends Error {
  constructor() {
    super("Tempo limite da verificação de sessão.");
    this.name = "RevalidationTimeoutError";
  }
}

export function classifyRevalidationFailure(error: unknown): RevalidationFailure {
  if (error instanceof MaintenanceError) return { kind: "maintenance" };
  if (error instanceof SessionChangedError || (error instanceof DOMException && error.name === "AbortError")) {
    return { kind: "cancelled" };
  }
  if (error instanceof RevalidationTimeoutError) return { kind: "timeout" };
  if (error instanceof ApiError) {
    const retryAfter = error.retryAfterMs ?? (error.status === 429 ? RATE_LIMIT_FALLBACK_MS : 0);
    const retryAt = retryAfter > 0 ? Date.now() + retryAfter : undefined;
    if (error.status === 403) return { kind: "forbidden", retryAt };
    if (error.status === 429) return { kind: "rate-limited", retryAt };
    if (error.status === 504) return { kind: "timeout", retryAt };
    if (error.status >= 500) return { kind: "unavailable", retryAt };
    return { kind: "invalid", retryAt };
  }
  if (error instanceof TypeError) return { kind: "network" };
  return { kind: "invalid" };
}

export function automaticRetryDelay(error: unknown): number | null {
  // An actual transport failure or HTTP response settled; do not launch a new
  // request after a local deadline while its headers might still be pending.
  if (!(error instanceof TypeError) && !(error instanceof ApiError &&
      !(error instanceof MaintenanceError) && [502, 503, 504].includes(error.status))) return null;
  const delay = Math.max(RETRY_BACKOFF_MS, error instanceof ApiError ? error.retryAfterMs ?? 0 : 0);
  return delay <= MAX_AUTOMATIC_RETRY_WAIT_MS ? delay : null;
}

export async function awaitRevalidation<T>(request: Promise<T>, signal: AbortSignal, timeoutMs = REVALIDATION_TIMEOUT_MS): Promise<T> {
  if (signal.aborted) throw new SessionChangedError();
  const deadline = performance.now() + timeoutMs;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel: (() => void) | undefined;
  const interrupted = new Promise<never>((_, reject) => {
    cancel = () => reject(new SessionChangedError());
    signal.addEventListener("abort", cancel, { once: true });
    timer = setTimeout(() => reject(new RevalidationTimeoutError()), timeoutMs);
  });
  try {
    const result = await Promise.race([request, interrupted]);
    if (signal.aborted) throw new SessionChangedError();
    if (performance.now() >= deadline) throw new RevalidationTimeoutError();
    return result;
  } catch (error) {
    if (signal.aborted) throw new SessionChangedError();
    if (performance.now() >= deadline) throw new RevalidationTimeoutError();
    throw error;
  } finally {
    clearTimeout(timer);
    if (cancel) signal.removeEventListener("abort", cancel);
  }
}

export function waitForRevalidationRetry(delay: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.reject(new SessionChangedError());
  return new Promise((resolve, reject) => {
    function cancel() {
      clearTimeout(timer);
      reject(new SessionChangedError());
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, delay);
    signal.addEventListener("abort", cancel, { once: true });
  });
}
