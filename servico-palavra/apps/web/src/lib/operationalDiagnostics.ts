// Only fixed categories are emitted. Never attach URLs, payloads or exceptions.
const families = new Set(["auth", "dashboard", "planos-biblicos", "conteudos", "categorias", "favoritos", "progresso", "admin", "health"]);

export function routeFamily(path: string): string {
  const parts = path.split("?")[0].split("/").filter(Boolean);
  const family = parts[0] === "api" ? parts[1] : parts[0];
  return family && families.has(family) ? family : "other";
}

export type ClientEvent = "api_response" | "network_failure" | "cancelled" | "duplicate_request" |
  "stale_response" | "timeout" | "render_failure" | "resource_failure" | "runtime_failure" | "page_performance";

let windowStarted = 0;
let emitted = 0;
let sequence = 0;

export function reportClientEvent(event: ClientEvent, fields: Record<string, string | number | undefined>, important = true) {
  if (typeof window === "undefined") return;
  const now = performance.now();
  if (now - windowStarted >= 60_000) { windowStarted = now; emitted = 0; sequence = 0; }
  if ((!important && ++sequence % 100 !== 0) || emitted >= 20) return;
  emitted++;
  // Callers supply fixed categories and numeric measurements only.
  console.info("[operations]", { event, ...fields });
}
