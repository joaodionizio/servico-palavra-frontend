import { routeFamily } from "@/lib/operationalDiagnostics";

let windowStarted = 0;
let emitted = 0;
let sequence = 0;
let dayStarted = 0;
let dailyEmitted = 0;
function dailyAllowed(now: number) {
  if (now - dayStarted >= 86_400_000) { dayStarted = now; dailyEmitted = 0; }
  if (dailyEmitted >= 600) return false;
  dailyEmitted++;
  return true;
}

export function reportProxy(event: string, path: string, method: string, status: number, durationMs: number, correlationId: string) {
  const now = performance.now();
  if (now - windowStarted >= 60_000) { windowStarted = now; emitted = 0; sequence = 0; }
  const important = status >= 400 || durationMs >= 1000;
  if ((!important && ++sequence % 100 !== 0) || emitted >= 60 || !dailyAllowed(now)) return;
  emitted++;
  console.info("[backend-proxy]", {
    event, route: routeFamily(path), method: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"].includes(method) ? method : "OTHER",
    status, durationMs: Math.round(durationMs * 10) / 10, correlationId
  });
}

let authWindowStarted = 0;
let authEmitted = 0;
export function allowAuthProxyLog() {
  const now = performance.now();
  if (now - authWindowStarted >= 60_000) { authWindowStarted = now; authEmitted = 0; }
  if (authEmitted >= 120 || !dailyAllowed(now)) return false;
  authEmitted++;
  return true;
}
