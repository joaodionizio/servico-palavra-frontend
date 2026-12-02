const DEFAULT_REDIRECT = "/app";
const INTERNAL_ORIGIN = "https://servico-palavra.invalid";
const ambiguousDecodedSegment = /[/\\\u0000-\u001f\u007f-\u009f]|%[0-9a-f]{2}/i;

/**
 * Accept only application routes after authentication. Untrusted query values
 * must never be sent directly to Next.js router.push().
 */
export function getSafePostLoginRedirect(candidate: string | null | undefined): string {
  if (
    !candidate ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\") ||
    /[\u0000-\u001f\u007f-\u009f]/.test(candidate) ||
    candidate.trim() !== candidate
  ) {
    return DEFAULT_REDIRECT;
  }

  try {
    const url = new URL(candidate, INTERNAL_ORIGIN);
    const isProtectedRoute =
      url.pathname === "/app" ||
      url.pathname.startsWith("/app/") ||
      url.pathname === "/admin" ||
      url.pathname.startsWith("/admin/");

    if (url.origin !== INTERNAL_ORIGIN || !isProtectedRoute) {
      return DEFAULT_REDIRECT;
    }

    // Query strings and fragments do not take part in route matching.
    const segments = url.pathname.split("/").map(decodeURIComponent);
    if (segments.some((segment) => ambiguousDecodedSegment.test(segment))) {
      return DEFAULT_REDIRECT;
    }

    // Resolve the admin aliases here so their page redirects cannot drop the suffix.
    const canonicalPath = segments.map(encodeURIComponent).join("/").replace(/^\/app\/admin(?=\/|$)/, "/admin");
    const destination = canonicalPath === "/admin" || canonicalPath === "/admin/" ? "/admin/conteudos" : canonicalPath;
    return `${destination}${url.search}${url.hash}`;
  } catch {
    return DEFAULT_REDIRECT;
  }
}
