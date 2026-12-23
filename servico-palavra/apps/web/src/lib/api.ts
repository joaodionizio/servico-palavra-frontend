import { activateMaintenance } from "@/lib/maintenance";
import { CORRELATION_HEADER, validCorrelationId } from "@/lib/authDiagnostics";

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
  retryCsrf?: boolean;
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

export function getSessionGeneration() {
  return sessionGeneration;
}

export function invalidateSession() {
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
    throw new SessionChangedError();
  }
}

async function fetchWithSessionCookies(url: string, options: RequestInit, onResponseHeaders?: (response?: Response) => void) {
  const response = fetch(url, { ...options, cache: "no-store", credentials: "include" });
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
    pendingResponseHeaders.delete(response);
    if (pendingResponseHeaders.size === 0) onPendingHeadersDrained?.();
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

async function request<T>(path: string, options: RequestOptions = {}, generation = sessionGeneration): Promise<T> {
  const {
    responseType = "json",
    retryCsrf = true,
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
      headers.set(CSRF_HEADER, await tokenRequest);
    }
  }
  if (sessionIntent?.aborted) throw new SessionChangedError();
  assertCurrentSession(generation, sessionTransition);

  // The form signal applies up to dispatch. Once sent, observe the response
  // and its cookies even if the form is no longer mounted.
  const response = await fetchWithSessionCookies(getApiUrl(path), { ...requestOptions, headers }, onResponseHeaders);
  const contentType = response.headers.get("Content-Type");
  const apiUnauthorized = response.status === 401 && !contentType?.toLowerCase().includes("text/html");
  if (apiUnauthorized && acceptUnauthorized) {
    assertCurrentSession(generation, sessionTransition);
    return undefined as T;
  }

  if (!response.ok) {
    let message = "Nao foi possivel concluir a solicitacao. Tente novamente.";

    try {
      const data = (await response.json()) as ApiEnvelope<unknown>;
      message = getErrorMessage(data) ?? message;
    } catch {
      if (response.status >= 500) {
        message = "A API esta temporariamente indisponivel.";
      }
    }

    assertCurrentSession(generation, sessionTransition);
    if (response.status === 400 && tokenRequest && message === "Token CSRF invalido.") {
      if (csrfTokenRequest === tokenRequest) {
        csrfTokenRequest = null;
      }
      if (retryCsrf) {
        return request<T>(path, { ...options, retryCsrf: false }, generation);
      }
    } else if (apiUnauthorized && !skipAuthExpiredHandler) {
      expireSession(message, validCorrelationId(response.headers.get(CORRELATION_HEADER)));
    }

    throw new ApiError(message, response.status, response.headers.get("Retry-After"), contentType);
  }

  const data = response.status === 204
    ? undefined
    : await (responseType === "text" ? response.text() : response.json());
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
