import { createHmac, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const BACKEND_URL_MISSING_MESSAGE = "API_BACKEND_URL não configurada.";
const BACKEND_UNAVAILABLE_MESSAGE = "A API esta temporariamente indisponivel. Aguarde alguns instantes e tente novamente.";
const CLIENT_IDENTITY_HEADER = "x-servicopalavra-client-identity";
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
      || header === CLIENT_IDENTITY_HEADER) {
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
  const configuredBackendUrl = process.env.API_BACKEND_URL?.trim();

  if (!configuredBackendUrl) {
    console.error("[backend-proxy] API_BACKEND_URL is not configured.");
    return NextResponse.json(
      {
        success: false,
        message: BACKEND_URL_MISSING_MESSAGE
      },
      { status: 500 }
    );
  }

  const backendOrigin = configuredBackendUrl.replace(/\/+$/, "");
  const { path } = await context.params;
  const backendPath = path.map(encodeURIComponent).join("/");
  const target = new URL(path[0] === "health" ? `/${backendPath}` : `/api/${backendPath}`, backendOrigin);
  target.search = request.nextUrl.search;
  const body = request.method === "GET" || request.method === "HEAD" ? undefined : await request.arrayBuffer();

  let upstream: Response;

  try {
    const headers = getForwardedHeaders(request);
    const identity = signClientIdentity(request, target);
    if (identity) {
      headers.set(CLIENT_IDENTITY_HEADER, identity);
    }

    upstream = await fetch(target, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      redirect: "manual"
    });
  } catch {
    console.error("[backend-proxy] Upstream request failed.", { method: request.method });

    return NextResponse.json(
      {
        success: false,
        message: BACKEND_UNAVAILABLE_MESSAGE
      },
      { status: 503 }
    );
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
