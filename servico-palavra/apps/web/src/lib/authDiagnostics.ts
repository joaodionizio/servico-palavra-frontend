const correlationPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const CORRELATION_HEADER = "X-Correlation-ID";

export function validCorrelationId(value: string | null | undefined): string | undefined {
  return value && correlationPattern.test(value) ? value.toLowerCase() : undefined;
}

// Browser diagnostics stay in the current browser console. Never attach the
// account, URL, response body, cookie, token or exception message.
let windowStarted = 0;
let emitted = 0;

export function reportAuthEvent(event: "revalidation" | "redirect_login", outcome: string, durationMs?: number, correlationId?: string) {
  const now = performance.now();
  if (now - windowStarted >= 60_000) { windowStarted = now; emitted = 0; }
  if (emitted++ >= 120) return;
  console.info("[auth]", {
    event,
    outcome,
    ...(durationMs === undefined ? {} : { durationMs: Math.round(durationMs * 10) / 10 }),
    ...(correlationId ? { correlationId: validCorrelationId(correlationId) } : {})
  });
}
