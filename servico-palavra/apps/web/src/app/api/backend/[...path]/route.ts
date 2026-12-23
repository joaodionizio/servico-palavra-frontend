import { createHmac, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { NextRequest, NextResponse } from "next/server";
import { CORRELATION_HEADER, validCorrelationId } from "@/lib/authDiagnostics";

export const runtime = "nodejs";

const BACKEND_URL_MISSING_MESSAGE = "API_BACKEND_URL não configurada.";
const BACKEND_UNAVAILABLE_MESSAGE = "A API esta temporariamente indisponivel. Aguarde alguns instantes e tente novamente.";
const CLIENT_IDENTITY_HEADER = "x-servicopalavra-client-identity";
const REVALIDATION_UPSTREAM_TIMEOUT_MS = 90_000;
const clientAddressHeaders = new Set([
  "forwarded", "x-vercel-forwarded-for", "x-real-ip", "cf-connecting-ip", "true-client-ip",
  "x-original-for", "x-original-proto", "x-original-host"
]);

const hopByHopHeaders = new Set([
  "connection",
  "content-length",
  "host",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade"
]);

// fetch may transparently decompress the upstream body, so these values can no
// longer describe the body written by Next.js.
const responseHeadersToRecalculate = new Set(["content-encoding", "content-length"]);

function getSetCookies(headers: Headers) {
  const headersWithGetSetCookie = headers as Headers & { getSetCookie?: () => string[] };
  const cookies = headersWithGetSetCookie.getSetCookie?.();

  if (cookies) {
    return cookies;
  }

  const setCookie = headers.get("set-cookie");
  return setCookie ? [setCookie] : [];
}

function getForwardedHeaders(request: NextRequest) {
  const headers = new Headers(request.headers);

  for (const header of request.headers.keys()) {
    if (hopByHopHeaders.has(header) || clientAddressHeaders.has(header) || header.startsWith("x-forwarded-")
      || header === CLIENT_IDENTITY_HEADER || header.toLowerCase() === CORRELATION_HEADER.toLowerCase()) {
      headers.delete(header);
    }
  }

  return headers;
}

function signClientIdentity(request: NextRequest, target: URL): string | undefined {
  const source = process.env.TRUSTED_CLIENT_IDENTITY_SOURCE;
  if (source === undefined || source === "disabled") {
    return undefined;
  }

  const key = process.env.TRUSTED_CLIENT_IDENTITY_KEY;
  if (source !== "vercel" || process.env.VERCEL !== "1" || target.protocol !== "https:"
    || key?.length !== 64 || !/^[0-9a-f]+$/i.test(key)) {
    throw new Error("Trusted client identity is misconfigured.");
  }

  // At Vercel ingress this header is overwritten with the connection's public IP.
  const ip = request.headers.get("x-forwarded-for");
  if (!ip || ip.includes("%") || !isIP(ip)) {
    throw new Error("Trusted client address is unavailable.");
  }

  const issued = Math.floor(Date.now() / 1000).toString();
  const nonce = randomUUID().replaceAll("-", "");
  const fields = ["v1", issued, nonce, ip];
  const message = [...fields, request.method, target.pathname + target.search].join("\n");
  const signature = createHmac("sha256", Buffer.from(key, "hex")).update(message).digest("hex");
  return [...fields, signature].join("|");
}

async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const revalidation = request.method === "GET" && path.length === 2 && path[0] === "auth" && path[1] === "me";
  const authentication = path.length === 2 && path[0] === "auth" && ["me", "csrf", "login", "register", "logout"].includes(path[1]);
  const correlationId = authentication ? randomUUID() : undefined;
  const started = performance.now();
  function logOutcome(event: string, status: number, backendCorrelationId?: string) {
    if (!correlationId) return;
    console.info("[auth-proxy]", {
      event,
      status,
      correlationId,
      durationMs: Math.round((performance.now() - started) * 10) / 10,
      ...(backendCorrelationId && backendCorrelationId !== correlationId ? { backendCorrelationId } : {})
    });
  }
  function failure(status: number, message: string, event: string) {
    logOutcome(event, status);
    return NextResponse.json({ success: false, message }, {
      status,
      ...(correlationId ? { headers: { [CORRELATION_HEADER]: correlationId } } : {})
    });
  }

  const configuredBackendUrl = process.env.API_BACKEND_URL?.trim();
  if (!configuredBackendUrl) {
    console.error("[backend-proxy] API_BACKEND_URL is not configured.");
    return failure(500, BACKEND_URL_MISSING_MESSAGE, "backend_unavailable");
  }

  const backendOrigin = configuredBackendUrl.replace(/\/+$/, "");
  const backendPath = path.map(encodeURIComponent).join("/");
  const target = new URL(path[0] === "health" ? `/${backendPath}` : `/api/${backendPath}`, backendOrigin);
  target.search = request.nextUrl.search;
  const body = request.method === "GET" || request.method === "HEAD" ? undefined : await request.arrayBuffer();
  const headers = getForwardedHeaders(request);
  if (correlationId) headers.set(CORRELATION_HEADER, correlationId);

  try {
    const identity = signClientIdentity(request, target);
    if (identity) headers.set(CLIENT_IDENTITY_HEADER, identity);
  } catch {
    if (!authentication) console.error("[backend-proxy] Upstream request failed.", { method: request.method });
    return failure(503, BACKEND_UNAVAILABLE_MESSAGE, "hmac_signing_failed");
  }

  // Limit only revalidation reads. Mutations and their response cookies keep
  // their existing coordination; no automatic mutation retry is introduced.
  const deadline = revalidation ? AbortSignal.timeout(REVALIDATION_UPSTREAM_TIMEOUT_MS) : undefined;
  const signal = deadline ? AbortSignal.any([deadline, request.signal]) : undefined;
  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      redirect: "manual",
      signal
    });
  } catch {
    if (deadline?.aborted) return failure(504, BACKEND_UNAVAILABLE_MESSAGE, "timeout");
    if (signal?.aborted) return failure(503, BACKEND_UNAVAILABLE_MESSAGE, "cancelled");
    if (!authentication) console.error("[backend-proxy] Upstream request failed.", { method: request.method });
    return failure(503, BACKEND_UNAVAILABLE_MESSAGE, "network_failure");
  }

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    const normalizedKey = key.toLowerCase();
    if (
      normalizedKey !== "set-cookie" &&
      normalizedKey !== CLIENT_IDENTITY_HEADER &&
      !hopByHopHeaders.has(normalizedKey) &&
      !responseHeadersToRecalculate.has(normalizedKey)
    ) {
      responseHeaders.set(key, value);
    }
  });
  if (correlationId) {
    const backendCorrelationId = validCorrelationId(upstream.headers.get(CORRELATION_HEADER));
    // The browser receives the proxy-generated ID even when the backend
    // rejected the transport and generated an independent ID.
    responseHeaders.set(CORRELATION_HEADER, correlationId);
    if (revalidation || upstream.status >= 400) {
      logOutcome(revalidation ? "revalidation_response" : "auth_response_failure", upstream.status, backendCorrelationId);
    }
  }

  // Append each value separately: combining Set-Cookie headers breaks cookies with Expires.
  for (const cookie of getSetCookies(upstream.headers)) {
    responseHeaders.append("Set-Cookie", cookie);
  }

  return new NextResponse(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders
  });
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
export const OPTIONS = proxy;
