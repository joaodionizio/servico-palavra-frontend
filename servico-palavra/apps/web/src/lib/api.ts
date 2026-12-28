import { activateMaintenance } from "@/lib/maintenance";
import { CORRELATION_HEADER, validCorrelationId } from "@/lib/authDiagnostics";
import { reportClientEvent, routeFamily } from "@/lib/operationalDiagnostics";

const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL;

// Production requests must stay on the Vercel origin so HttpOnly cookies are
// first-party. A direct Render URL here would reintroduce the mobile CSRF issue.
const API_URL =
  process.env.NODE_ENV === "production"
    ? configuredApiUrl?.startsWith("/")
      ? configuredApiUrl
      : "/api/backend"
    : configuredApiUrl ?? "http://localhost:5000";
const CSRF_ENDPOINT = "/api/auth/csrf";
const CSRF_HEADER = "X-CSRF-TOKEN";
const SIGN_IN_COORDINATION_TIMEOUT_MS = 120_000;
const LOGOUT_COORDINATION_TIMEOUT_MS = 10_000;
const CSRF_PREPARATION_TIMEOUT_MS = 120_000;
const CSRF_RETRY_DELAY_MS = 1_000;

export function normalizeApiPath(path: string) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const isSameOriginProxy = API_URL.replace(/\/+$/, "") === "/api/backend";

  if (isSameOriginProxy && normalizedPath.startsWith("/api/")) {
    return normalizedPath.slice("/api".length);
  }

  return normalizedPath;
}

function getApiUrl(path: string) {
  return `${API_URL.replace(/\/+$/, "")}${normalizeApiPath(path)}`;
}

export type AuthExpiredDetail = {
  status: 401;
  message: string;
  correlationId?: string;
};

export const AUTH_EXPIRED_EVENT = "servico-palavra:auth-expired";

export type SessionTransitionKind = "login" | "register" | "logout";

export type ApiOptions = RequestInit & {
  skipAuthExpiredHandler?: boolean;
  acceptUnauthorized?: boolean;
  sessionTransition?: number;
  sessionIntent?: AbortSignal;
  onResponseHeaders?: (response?: Response) => void;
};

type RequestOptions = ApiOptions & {
  responseType?: "json" | "text";
};

type ApiEnvelope<T> = {
  success?: boolean;
  data?: T;
  message?: string | null;
  error?: string | null;
  errors?: string[] | Record<string, string[]> | null;
  title?: string | null;
};

type CsrfPayload = {
  token?: string;
};

export class ApiError extends Error {
  status: number;
  retryAfterMs?: number;
  readonly responseContentType?: string | null;

  constructor(message: string, status: number, retryAfter?: string | null, responseContentType?: string | null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.responseContentType = responseContentType;
    if (retryAfter) {
      const delay = /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : Date.parse(retryAfter) - Date.now();
      if (Number.isFinite(delay)) this.retryAfterMs = Math.max(0, delay);
    }
  }
}

export class MaintenanceError extends ApiError {
  constructor(retryAfter: string | null) {
    super("Serviço em manutenção. Tente novamente em alguns instantes.", 503, retryAfter);
  }
}

export class SessionChangedError extends Error {
  constructor() {
    super("Sua sessão mudou. Tente novamente.");
    this.name = "SessionChangedError";
  }
}

export class SessionTransitionTimeoutError extends Error {
  constructor() {
    super("O tempo de espera pelas requisições em andamento expirou. Aguarde alguns instantes e tente novamente.");
    this.name = "SessionTransitionTimeoutError";
  }
}

class ClientRequestTimeoutError extends Error {
  constructor(write: boolean) {
    super(write
      ? "O tempo de espera expirou. A operação pode ter sido concluída. Atualize os dados antes de tentar novamente."
      : "O tempo de espera expirou. Tente novamente.");
    this.name = "ClientRequestTimeoutError";
  }
}

// Stop observing after the outer deadline. A dispatched request remains
// tracked until headers settle, so a late cookie cannot race a session change.
function withClientDeadline<T>(operation: Promise<T>, write: boolean): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ClientRequestTimeoutError(write)), 100_000);
  });
  return Promise.race([operation, timeout]).finally(() => clearTimeout(timer));
}

class CsrfPreparationTimeoutError extends Error {
  constructor() {
    super("Não foi possível estabelecer a conexão no tempo esperado. Tente novamente.");
    this.name = "CsrfPreparationTimeoutError";
  }
}

let sessionGeneration = 0;
let activeTransition: { generation: number; completion: Promise<unknown> } | null = null;
const pendingResponseHeaders = new Set<Promise<Response>>();
let onPendingHeadersDrained: (() => void) | undefined;
let pendingCsrfHeaders: Promise<Response> | null = null;
let csrfTokenRequest: Promise<string> | null = null;

declare global {
  interface Window {
    __spSessionStart?: { request: Promise<Response>; started: number };
  }
}

// Adopt the document's GET once. A session change must wait for its response
// headers even if hydration was delayed and we discard the body.
let initialSession = typeof window !== "undefined" ? window.__spSessionStart : undefined;
if (initialSession) {
  delete window.__spSessionStart;
  const { request } = initialSession;
  pendingResponseHeaders.add(request);
  void request.then(() => releaseHeaders(request), () => releaseHeaders(request));
  window.addEventListener("pagehide", () => { initialSession = undefined; }, { once: true });
}

function releaseHeaders(request: Promise<Response>) {
  pendingResponseHeaders.delete(request);
  if (pendingResponseHeaders.size === 0) onPendingHeadersDrained?.();
}

export function getSessionGeneration() {
  return sessionGeneration;
}

export function invalidateSession() {
  initialSession = undefined;
  sessionGeneration += 1;
  csrfTokenRequest = null;
}

export function getSessionTransition() {
  return activeTransition?.completion;
}

function waitForPendingHeaders(signal: AbortSignal, timeoutMs: number): Promise<void> {
  if (signal.aborted) return Promise.reject(new SessionChangedError());
  if (pendingResponseHeaders.size === 0) return Promise.resolve();

  const deadline = performance.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    function finish(error?: Error) {
      clearTimeout(timer);
      onPendingHeadersDrained = undefined;
      signal.removeEventListener("abort", onAbort);
      if (error) reject(error);
      else resolve();
    }

    function onAbort() {
      finish(new SessionChangedError());
    }

    const timer = setTimeout(() => finish(new SessionTransitionTimeoutError()), timeoutMs);
    onPendingHeadersDrained = () => {
      finish(performance.now() >= deadline ? new SessionTransitionTimeoutError() : undefined);
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

export async function runSessionTransition<T>(
  kind: SessionTransitionKind,
  operation: (generation: number) => Promise<T>,
  signal: AbortSignal
): Promise<T> {
  if (signal.aborted) throw new SessionChangedError();
  if (activeTransition) {
    throw new Error("Aguarde a operação de sessão em andamento e tente novamente.");
  }

  invalidateSession();
  const generation = sessionGeneration;
  // Even reads can renew the auth cookie. An expired wait leaves those
  // requests tracked so the next attempt still waits for their headers.
  const timeoutMs = kind === "logout" ? LOGOUT_COORDINATION_TIMEOUT_MS : SIGN_IN_COORDINATION_TIMEOUT_MS;
  const completion = waitForPendingHeaders(signal, timeoutMs)
    .then(() => {
      if (signal.aborted) throw new SessionChangedError();
      return operation(generation);
    })
    .finally(() => {
      invalidateSession();
      activeTransition = null;
    });

  activeTransition = { generation, completion };
  return completion;
}

function assertCurrentSession(generation: number, transition?: number) {
  if (generation !== sessionGeneration || activeTransition?.generation !== transition) {
    reportClientEvent("stale_response", {});
    throw new SessionChangedError();
  }
}

async function fetchWithSessionCookies(url: string, options: RequestInit, onResponseHeaders?: (response?: Response) => void) {
  const early = options.method === "GET" && url === "/api/backend/auth/me" ? initialSession : undefined;
  if (early) initialSession = undefined;
  const response = early && performance.now() - early.started < 3000
    ? early.request
    : fetch(url, { ...options, cache: "no-store", credentials: "include" });
  pendingResponseHeaders.add(response);
  try {
    const result = onResponseHeaders ? await response.then(
      (received) => { onResponseHeaders?.(received); return received; },
      (error: unknown) => { onResponseHeaders(); throw error; }
    ) : await response;
    if (result.status === 503 && result.headers.get("X-ServicoPalavra-Maintenance") === "active") {
      activateMaintenance();
      throw new MaintenanceError(result.headers.get("Retry-After"));
    }
    return result;
  } finally {
    releaseHeaders(response);
  }
}

export function expireSession(message: string, correlationId?: string) {
  invalidateSession();

  if (typeof window === "undefined") {
    return;
  }

  window.dispatchEvent(
    new CustomEvent<AuthExpiredDetail>(AUTH_EXPIRED_EVENT, {
      detail: { status: 401, message, correlationId: validCorrelationId(correlationId) }
    })
  );
}

function isWriteMethod(method?: string) {
  const normalizedMethod = (method ?? "GET").toUpperCase();
  return !["GET", "HEAD", "OPTIONS"].includes(normalizedMethod);
}

function hasRequestBody(options: RequestInit) {
  return options.body !== undefined && options.body !== null;
}

function getErrorMessage(data: ApiEnvelope<unknown>) {
  if (Array.isArray(data.errors)) {
    return data.errors.join(" ");
  }

  if (data.errors && typeof data.errors === "object") {
    return Object.values(data.errors).flat().join(" ");
  }

  if (data.message ?? data.error ?? data.title) {
    return data.message ?? data.error ?? data.title;
  }

  return null;
}

async function readCsrfToken(response: Response) {
  if (!response.ok) {
    throw new ApiError("Nao foi possivel preparar a seguranca da requisicao.", response.status, response.headers.get("Retry-After"));
  }

  const data = (await response.json()) as ApiEnvelope<CsrfPayload> & CsrfPayload;
  const token = data.data?.token ?? data.token;

  if (!token) {
    throw new ApiError("Token CSRF nao retornado pela API.", response.status);
  }

  return token;
}

function getCsrfToken(generation: number, transition?: number) {
  if (csrfTokenRequest) {
    return csrfTokenRequest;
  }

  function fetchTokenHeaders() {
    assertCurrentSession(generation, transition);
    return fetchWithSessionCookies(getApiUrl(CSRF_ENDPOINT), { headers: { Accept: "application/json" } });
  }

  // CSRF can also set a cookie. An invalidation may replace the token promise
  // while its body is still pending, but only after the older headers arrive.
  const headers = pendingCsrfHeaders
    ? pendingCsrfHeaders.then(fetchTokenHeaders, fetchTokenHeaders)
    : fetchTokenHeaders();
  pendingCsrfHeaders = headers;

  function releaseHeaders() {
    if (pendingCsrfHeaders === headers) {
      pendingCsrfHeaders = null;
    }
  }
  void headers.then(releaseHeaders, releaseHeaders);

  const request = headers.then(readCsrfToken).catch((error: unknown) => {
    if (csrfTokenRequest === request) {
      csrfTokenRequest = null;
    }
    throw error;
  });
  // The promise itself is the cache. Old completions cannot replace it.
  csrfTokenRequest = request;
  return request;
}

function isRecoverableCsrfError(error: unknown) {
  if (error instanceof MaintenanceError) return false;
  return error instanceof TypeError || error instanceof SyntaxError ||
    (error instanceof ApiError && [502, 503, 504].includes(error.status));
}

async function prepareAuthCsrf(generation: number, transition: number | undefined, intent: AbortSignal) {
  const deadline = performance.now() + CSRF_PREPARATION_TIMEOUT_MS;
  const timeoutError = new CsrfPreparationTimeoutError();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let rejectPreparation: (error: Error) => void;

  function onAbort() {
    rejectPreparation(new SessionChangedError());
  }

  function assertPreparing() {
    if (intent.aborted) throw new SessionChangedError();
    if (performance.now() >= deadline) throw timeoutError;
    assertCurrentSession(generation, transition);
  }

  assertPreparing();
  const interrupted = new Promise<never>((_, reject) => {
    rejectPreparation = reject;
    timeout = setTimeout(() => reject(timeoutError), CSRF_PREPARATION_TIMEOUT_MS);
    intent.addEventListener("abort", onAbort, { once: true });
  });

  async function readToken() {
    const tokenRequest = getCsrfToken(generation, transition);
    try {
      return { tokenRequest, token: await tokenRequest };
    } catch (error) {
      assertPreparing();
      if (!isRecoverableCsrfError(error)) throw error;

      // Only retry after the earlier GET has settled. Its headers can carry
      // cookies, just like any other credentialed response.
      const delay = new Promise<void>((resolve) => {
        retryTimer = setTimeout(resolve, CSRF_RETRY_DELAY_MS);
      });
      await Promise.race([delay, interrupted]);
      assertPreparing();
      const retry = getCsrfToken(generation, transition);
      return { tokenRequest: retry, token: await retry };
    }
  }

  try {
    // Cancel the intent only. A sent GET stays tracked until its headers
    // settle, even if this form has gone away or used up its preparation time.
    const csrf = await Promise.race([readToken(), interrupted]);
    assertPreparing();
    return csrf;
  } catch (error) {
    if (isRecoverableCsrfError(error)) {
      throw new Error("Não foi possível estabelecer a conexão. Tente novamente.", { cause: error });
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    clearTimeout(retryTimer);
    intent.removeEventListener("abort", onAbort);
  }
}

// Only these read-only contracts may be retried. Authentication and writes
// retain their own coordination and are never retried here.
const safeRead = /^\/api\/(?:dashboard\/me|categorias|conteudos(?:\/[^/?]+)?|favoritos|planos-biblicos\/(?:ativo|me\/(?:ativo(?:\/(?:resumo|cronograma))?|historico)|progresso\/posicao-atual|[^/?]+(?:\/dias|\/calendario\/atrasos)?))$/;
const pendingReads = new Map<string, number>();
let retrySlots = 0;
let retryWindowStarted = 0;
let retryAttempts = 0;

function retryDelay(response?: Response): number | undefined {
  const header = response?.headers.get("Retry-After");
  if (!header) return 1000 + Math.floor(Math.random() * 250);
  const delay = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now();
  if (!Number.isFinite(delay) || delay > 2000) return undefined;
  return Math.max(1000, delay);
}

function waitForRetry(delay: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new SessionChangedError()); return; }
    const timer = setTimeout(() => { signal?.removeEventListener("abort", abort); resolve(); }, delay);
    function abort() { clearTimeout(timer); reject(new SessionChangedError()); }
    signal?.addEventListener("abort", abort, { once: true });
  });
}

async function requestWithDiagnostics(path: string, url: string, options: RequestInit, generation: number,
  onResponseHeaders?: (response?: Response) => void) {
  const method = (options.method ?? "GET").toUpperCase();
  const family = routeFamily(path);
  const retryable = method === "GET" && safeRead.test(path.split("?")[0]);
  const key = retryable ? `${generation}:${path}` : undefined;
  const started = performance.now();
  if (key) {
    const count = pendingReads.get(key) ?? 0;
    pendingReads.set(key, count + 1);
    if (count) reportClientEvent("duplicate_request", { route: family });
  }
  function send() {
    const operation = fetchWithSessionCookies(url, options, onResponseHeaders);
    return family === "auth" || family === "other" ? operation : withClientDeadline(operation, isWriteMethod(method));
  }
  async function retry(response?: Response) {
    const delay = retryDelay(response);
    const now = performance.now();
    if (now - retryWindowStarted >= 60_000) { retryWindowStarted = now; retryAttempts = 0; }
    if (!retryable || delay === undefined || retrySlots >= 2 || retryAttempts >= 10 || now - started >= 10_000) return undefined;
    retryAttempts++;
    retrySlots++;
    try {
      if (response?.body) void response.body.cancel().catch(() => {});
      await waitForRetry(delay, options.signal);
      assertCurrentSession(generation);
      return await send();
    } finally { retrySlots--; }
  }
  try {
    let response: Response;
    let wasRetried = false;
    try {
      response = await send();
    } catch (error) {
      if (!(error instanceof TypeError) || options.signal?.aborted) throw error;
      const retried = await retry();
      if (!retried) throw error;
      response = retried;
      wasRetried = true;
    }
    if (!wasRetried && [502, 503, 504].includes(response.status) && response.headers.get("X-ServicoPalavra-Maintenance") !== "active") {
      response = (await retry(response)) ?? response;
    }
    const durationMs = Math.round((performance.now() - started) * 10) / 10;
    if (family !== "auth") reportClientEvent("api_response", {
      route: family, status: response.status, durationMs,
      correlationId: validCorrelationId(response.headers.get(CORRELATION_HEADER))
    }, response.status >= 400 || durationMs >= 1000);
    return response;
  } catch (error) {
    if (family !== "auth") {
      if (error instanceof MaintenanceError) reportClientEvent("api_response", { route: family, status: 503, outcome: "maintenance" });
      else if (error instanceof ClientRequestTimeoutError) reportClientEvent("timeout", { route: family });
      else reportClientEvent(options.signal?.aborted || error instanceof SessionChangedError ? "cancelled" : "network_failure",
        { route: family, durationMs: Math.round(performance.now() - started) });
    }
    throw error;
  } finally {
    if (key) {
      const count = (pendingReads.get(key) ?? 1) - 1;
      if (count) pendingReads.set(key, count);
      else pendingReads.delete(key);
    }
  }
}

async function request<T>(path: string, options: RequestOptions = {}, generation = sessionGeneration): Promise<T> {
  const {
    responseType = "json",
    skipAuthExpiredHandler = false,
    acceptUnauthorized = false,
    sessionTransition,
    sessionIntent,
    onResponseHeaders,
    ...requestOptions
  } = options;
  assertCurrentSession(generation, sessionTransition);

  const headers = new Headers(requestOptions.headers);
  if (hasRequestBody(requestOptions) && !(requestOptions.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let tokenRequest: Promise<string> | undefined;
  if (isWriteMethod(requestOptions.method)) {
    if (sessionIntent) {
      const csrf = await prepareAuthCsrf(generation, sessionTransition, sessionIntent);
      tokenRequest = csrf.tokenRequest;
      headers.set(CSRF_HEADER, csrf.token);
    } else {
      tokenRequest = getCsrfToken(generation, sessionTransition);
      headers.set(CSRF_HEADER, await (routeFamily(path) === "other" ? tokenRequest : withClientDeadline(tokenRequest, false)));
    }
  }
  if (sessionIntent?.aborted) throw new SessionChangedError();
  assertCurrentSession(generation, sessionTransition);

  // The form signal applies up to dispatch. Once sent, observe the response
  // and its cookies even if the form is no longer mounted.
  const response = await requestWithDiagnostics(path, getApiUrl(path), { ...requestOptions, headers }, generation, onResponseHeaders);
  const contentType = response.headers.get("Content-Type");
  const apiUnauthorized = response.status === 401 && !contentType?.toLowerCase().includes("text/html");
  if (apiUnauthorized && acceptUnauthorized) {
    assertCurrentSession(generation, sessionTransition);
    return undefined as T;
  }

  if (!response.ok) {
    let message = "Nao foi possivel concluir a solicitacao. Tente novamente.";

    try {
      const body = response.json() as Promise<ApiEnvelope<unknown>>;
      const family = routeFamily(path);
      const data = family === "auth" || family === "other" ? await body : await withClientDeadline(body, isWriteMethod(requestOptions.method));
      message = getErrorMessage(data) ?? message;
    } catch (error) {
      if (error instanceof ClientRequestTimeoutError) throw error;
      if (response.status >= 500) {
        message = "A API esta temporariamente indisponivel.";
      }
    }

    assertCurrentSession(generation, sessionTransition);
    if (response.status === 400 && tokenRequest && message === "Token CSRF invalido.") {
      if (csrfTokenRequest === tokenRequest) {
        csrfTokenRequest = null;
      }
      // A nova tentativa depende de outra ação do usuário.
      message = "Não foi possível validar a solicitação. Tente novamente.";
    } else if (apiUnauthorized && !skipAuthExpiredHandler) {
      expireSession(message, validCorrelationId(response.headers.get(CORRELATION_HEADER)));
    }

    throw new ApiError(message, response.status, response.headers.get("Retry-After"), contentType);
  }

  const body = response.status === 204 ? undefined : responseType === "text" ? response.text() : response.json();
  const data = !body ? undefined :
    await (["auth", "other"].includes(routeFamily(path)) ? body : withClientDeadline(body, isWriteMethod(requestOptions.method)));
  assertCurrentSession(generation, sessionTransition);
  return data as T;
}

export const api = {
  get: <T>(path: string, options?: ApiOptions) => request<T>(path, { ...options, method: "GET" }),
  getText: (path: string, options?: ApiOptions) => request<string>(path, { ...options, method: "GET", responseType: "text" }),
  post: <T, B = unknown>(path: string, body?: B, options?: ApiOptions) =>
    request<T>(path, { ...options, method: "POST", body: body === undefined ? undefined : JSON.stringify(body) }),
  put: <T, B = unknown>(path: string, body?: B, options?: ApiOptions) =>
    request<T>(path, { ...options, method: "PUT", body: body === undefined ? undefined : JSON.stringify(body) }),
  patch: <T, B = unknown>(path: string, body?: B, options?: ApiOptions) =>
    request<T>(path, { ...options, method: "PATCH", body: body === undefined ? undefined : JSON.stringify(body) }),
  delete: <T>(path: string, options?: ApiOptions) => request<T>(path, { ...options, method: "DELETE" })
};

export { API_URL };
