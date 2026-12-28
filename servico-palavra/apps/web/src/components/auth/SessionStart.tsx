// Only parser-inserted scripts run. Client navigation continues to use AuthProvider.
// The document contains a constant URL, never cookies, identity or private HTML.
const start = `(() => {
  if (document.prerendering || document.visibilityState !== "visible" || window.__spSessionStart) return;
  const request = fetch("/api/backend/auth/me", {credentials:"include", cache:"no-store"});
  request.catch(() => {});
  window.__spSessionStart = {request, started:performance.now()};
})()`;

export function SessionStart() {
  if (process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_API_URL !== "/api/backend") return null;
  return <script dangerouslySetInnerHTML={{ __html: start }} />;
}
