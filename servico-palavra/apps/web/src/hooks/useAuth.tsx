"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { resetCalendarOffer } from "@/lib/calendarOffer";
import { getMe, login, logout, register, updateMe } from "@/lib/auth";
import { CORRELATION_HEADER, reportAuthEvent, validCorrelationId } from "@/lib/authDiagnostics";
import { automaticRetryDelay, awaitRevalidation, classifyRevalidationFailure, waitForRevalidationRetry, type RevalidationFailure } from "@/lib/authRevalidation";
import {
  ApiError, AUTH_EXPIRED_EVENT, expireSession, getSessionGeneration, getSessionTransition,
  invalidateSession, runSessionTransition, SessionChangedError, type SessionTransitionKind, type AuthExpiredDetail
} from "@/lib/api";
import type { LoginPayload, RegisterPayload, UpdateProfilePayload, Usuario } from "@/types/auth";

type AuthStatus = "idle" | "loading" | "authenticated" | "unauthenticated" | "expired" | "signed-out" | "indeterminate";

type Session = {
  usuario: Usuario | null;
  status: AuthStatus;
  failure?: RevalidationFailure;
};

type AuthContextValue = Session & {
  loading: boolean;
  refreshUsuario: (options?: { force?: boolean }) => Promise<Usuario | null>;
  signIn: (payload: LoginPayload, intent?: AbortSignal) => Promise<Usuario>;
  signUp: (payload: RegisterPayload, intent?: AbortSignal) => Promise<Usuario>;
  updateProfile: (payload: UpdateProfilePayload) => Promise<Usuario>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<Session>({ usuario: null, status: "idle" });
  const currentSession = useRef<Session>({ usuario: null, status: "idle" });
  const lifetime = useRef<AbortController | null>(null);
  const pendingGetMe = useRef<{ generation: number; request: Promise<Usuario | null>; controller: AbortController } | null>(null);
  const pendingTransport = useRef<{ generation: number; headersSettled: boolean; request: Promise<Usuario>; correlationId?: string } | null>(null);

  const cancelRevalidation = useCallback(() => {
    pendingGetMe.current?.controller.abort();
    pendingGetMe.current = null;
  }, []);

  const publishSession = useCallback((usuario: Usuario | null, status: AuthStatus, failure?: RevalidationFailure) => {
    const next = { usuario, status, failure };
    currentSession.current = next;
    setSession(next);
  }, []);

  const refreshUsuario = useCallback((options: { force?: boolean } = {}) => {
    const owner = lifetime.current;
    if (!owner) return Promise.resolve(null);

    const generation = getSessionGeneration();
    const transition = getSessionTransition();
    if (!options.force) {
      if (pendingGetMe.current?.generation === generation) return pendingGetMe.current.request;
      if (currentSession.current.status === "authenticated") return Promise.resolve(currentSession.current.usuario);
      if (!transition && ["unauthenticated", "expired", "signed-out"].includes(currentSession.current.status)) {
        return Promise.resolve(null);
      }
    }
    if (currentSession.current.failure?.retryAt && Date.now() < currentSession.current.failure.retryAt) {
      return Promise.resolve(null);
    }

    cancelRevalidation();
    const controller = new AbortController();
    // Keep the last verified user in memory, but AuthGate hides its children
    // while authorization is unknown. The cookie is untouched.
    publishSession(currentSession.current.usuario, "loading");

    const request = Promise.resolve().then(async () => {
      if (transition) {
        await transition.catch(() => undefined);
        if (getSessionTransition() || pendingGetMe.current?.request !== request) return null;
        pendingGetMe.current.generation = getSessionGeneration();
      }
      function isCurrent() {
        return lifetime.current === owner && !controller.signal.aborted && pendingGetMe.current?.request === request &&
          pendingGetMe.current.generation === getSessionGeneration();
      }
      async function readCurrentSession() {
        if (!isCurrent()) throw new SessionChangedError();
        const currentGeneration = getSessionGeneration();
        let transport = pendingTransport.current;
        // A sent GET may renew the cookie. Reuse it until its headers arrive;
        // cancellation/deadline only stops observing the obsolete intention.
        if (!transport || transport.generation !== currentGeneration || transport.headersSettled) {
          const next: NonNullable<typeof pendingTransport.current> = {
            generation: currentGeneration,
            headersSettled: false,
            request: getMe((response) => {
              next.headersSettled = true;
              next.correlationId = validCorrelationId(response?.headers.get(CORRELATION_HEADER));
            })
          };
          pendingTransport.current = next;
          transport = next;
        }
        const started = performance.now();
        try {
          const usuario = await awaitRevalidation(transport.request, controller.signal);
          reportAuthEvent("revalidation", "session_valid", performance.now() - started, transport.correlationId);
          return usuario;
        } catch (error) {
          const outcome = error instanceof ApiError && error.status === 401 ? "session_invalid" : classifyRevalidationFailure(error).kind;
          reportAuthEvent("revalidation", outcome, performance.now() - started, transport.correlationId);
          throw error;
        }
      }

      if (!isCurrent()) return null;
      try {
        let usuario: Usuario;
        try {
          usuario = await readCurrentSession();
        } catch (error) {
          const delay = automaticRetryDelay(error);
          if (!isCurrent() || delay === null) throw error;
          await waitForRevalidationRetry(delay, controller.signal);
          usuario = await readCurrentSession();
        }
        if (!isCurrent()) return null;
        const priorUserId = currentSession.current.usuario?.id;
        if (priorUserId && priorUserId !== usuario.id) {
          invalidateSession();
          resetCalendarOffer(priorUserId);
          resetCalendarOffer(usuario.id);
        }
        publishSession(usuario, "authenticated");
        return usuario;
      } catch (error) {
        if (!isCurrent()) return null;
        if (error instanceof ApiError && error.status === 401) {
          expireSession(error.message, pendingTransport.current?.correlationId);
        } else {
          publishSession(currentSession.current.usuario, "indeterminate", classifyRevalidationFailure(error));
        }
        return null;
      }
    }).finally(() => {
      if (pendingGetMe.current?.request === request) pendingGetMe.current = null;
    });

    pendingGetMe.current = { generation, request, controller };
    return request;
  }, [cancelRevalidation, publishSession]);

  const changeSession = useCallback(async <T extends Usuario | null>(
    kind: SessionTransitionKind,
    operation: (generation: number, signal: AbortSignal) => Promise<T>,
    intent?: AbortSignal
  ) => {
    const owner = lifetime.current;
    if (!owner || intent?.aborted) throw new SessionChangedError();

    const controller = new AbortController();
    function cancel() {
      controller.abort();
    }
    const listenerOptions = { once: true, signal: controller.signal };
    owner.signal.addEventListener("abort", cancel, listenerOptions);
    intent?.addEventListener("abort", cancel, listenerOptions);
    if (!getSessionTransition()) cancelRevalidation();
    try {
      return await runSessionTransition(kind, async (generation) => {
        const priorUserId = currentSession.current.usuario?.id;
        const usuario = await operation(generation, controller.signal);
        const offerOwner = usuario?.id ?? priorUserId;
        if (offerOwner) resetCalendarOffer(offerOwner);
        if (lifetime.current !== owner) throw new SessionChangedError();
        cancelRevalidation();
        publishSession(usuario, usuario ? "authenticated" : "signed-out");
        return usuario;
      }, controller.signal);
    } catch (error) {
      if (lifetime.current === owner && !getSessionTransition() && currentSession.current.status === "loading") {
        publishSession(currentSession.current.usuario, "indeterminate", { kind: "cancelled" });
      }
      throw error;
    } finally {
      controller.abort();
    }
  }, [cancelRevalidation, publishSession]);

  const signIn = useCallback((payload: LoginPayload, intent?: AbortSignal) =>
    changeSession("login", async (generation, signal) => (await login(payload, generation, signal)).usuario, intent),
  [changeSession]);

  const signUp = useCallback((payload: RegisterPayload, intent?: AbortSignal) =>
    changeSession("register", async (generation, signal) => (await register(payload, generation, signal)).usuario, intent),
  [changeSession]);

  const signOut = useCallback(async () => {
    await changeSession("logout", async (generation) => {
      await logout(generation);
      return null;
    });
  }, [changeSession]);

  const updateProfile = useCallback(async (payload: UpdateProfilePayload) => {
    const owner = lifetime.current;
    const generation = getSessionGeneration();
    if (!owner) throw new SessionChangedError();

    const usuario = await updateMe(payload);
    if (lifetime.current !== owner || generation !== getSessionGeneration()) throw new SessionChangedError();

    cancelRevalidation();
    publishSession(usuario, "authenticated");
    return usuario;
  }, [cancelRevalidation, publishSession]);

  useLayoutEffect(() => {
    const owner = new AbortController();
    lifetime.current = owner;
    return () => {
      lifetime.current = null;
      cancelRevalidation();
      // End pre-dispatch waits. Sent auth requests still settle normally.
      owner.abort();
      if (!getSessionTransition()) invalidateSession();
    };
  }, [cancelRevalidation]);

  useLayoutEffect(() => {
    function handleAuthExpired(event: Event) {
      if (["expired", "signed-out"].includes(currentSession.current.status)) return;
      const { pathname, search, hash } = window.location;
      const currentPath = `${pathname}${search}${hash}`;
      const redirectTarget = pathname === "/login" ? "/login?expired=1" : `/login?expired=1&redirect=${encodeURIComponent(currentPath)}`;

      const priorUserId = currentSession.current.usuario?.id;
      if (priorUserId) resetCalendarOffer(priorUserId);
      cancelRevalidation();
      publishSession(null, "expired");
      if (currentPath !== redirectTarget) {
        reportAuthEvent("redirect_login", "session_invalid", undefined, (event as CustomEvent<AuthExpiredDetail>).detail?.correlationId);
        router.replace(redirectTarget);
      }
    }

    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
  }, [cancelRevalidation, publishSession, router]);

  const value = useMemo(
    () => ({ ...session, loading: session.status === "loading", refreshUsuario, signIn, signOut, signUp, updateProfile }),
    [refreshUsuario, session, signIn, signOut, signUp, updateProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth deve ser usado dentro de AuthProvider.");
  }

  return context;
}
