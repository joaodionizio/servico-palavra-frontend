"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { resetCalendarOffer } from "@/lib/calendarOffer";
import { getMe, login, logout, register, updateMe } from "@/lib/auth";
import {
  ApiError, AUTH_EXPIRED_EVENT, expireSession, getSessionGeneration, getSessionTransition,
  invalidateSession, runSessionTransition, SessionChangedError, type SessionTransitionKind
} from "@/lib/api";
import type { LoginPayload, RegisterPayload, UpdateProfilePayload, Usuario } from "@/types/auth";

type AuthStatus = "idle" | "loading" | "authenticated" | "unauthenticated" | "expired" | "signed-out";

type Session = {
  usuario: Usuario | null;
  status: AuthStatus;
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
  const pendingGetMe = useRef<{ generation: number; request: Promise<Usuario | null> } | null>(null);

  const publishSession = useCallback((usuario: Usuario | null, status: AuthStatus) => {
    const next = { usuario, status };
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

    if (currentSession.current.status !== "authenticated") {
      publishSession(null, "loading");
    }

    const request = Promise.resolve().then(async () => {
      if (transition) {
        // A provider mounted during a transition has to read the resulting cookie.
        await transition.catch(() => undefined);
        if (getSessionTransition() || pendingGetMe.current?.request !== request) return null;
        pendingGetMe.current.generation = getSessionGeneration();
      }
      function isCurrent() {
        return lifetime.current === owner && pendingGetMe.current?.request === request &&
          pendingGetMe.current.generation === getSessionGeneration();
      }

      if (!isCurrent()) return null;
      try {
        const usuario = await getMe();
        if (!isCurrent()) return null;
        publishSession(usuario, "authenticated");
        return usuario;
      } catch (error) {
        if (!isCurrent()) return null;
        if (error instanceof ApiError && error.status === 401) {
          expireSession(error.message);
        } else if (currentSession.current.status === "loading") {
          publishSession(null, "unauthenticated");
        }
        return null;
      }
    }).finally(() => {
      if (pendingGetMe.current?.request === request) {
        pendingGetMe.current = null;
      }
    });

    pendingGetMe.current = { generation, request };
    return request;
  }, [publishSession]);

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
    try {
      return await runSessionTransition(kind, async (generation) => {
        const priorUserId = currentSession.current.usuario?.id;
        const usuario = await operation(generation, controller.signal);
        const offerOwner = usuario?.id ?? priorUserId;
        if (offerOwner) await resetCalendarOffer(offerOwner);
        if (lifetime.current !== owner) throw new SessionChangedError();
        pendingGetMe.current = null;
        publishSession(usuario, usuario ? "authenticated" : "signed-out");
        return usuario;
      }, controller.signal);
    } catch (error) {
      if (lifetime.current === owner && !getSessionTransition() && currentSession.current.status === "loading") {
        publishSession(null, "idle");
      }
      throw error;
    } finally {
      controller.abort();
    }
  }, [publishSession]);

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

    pendingGetMe.current = null;
    publishSession(usuario, "authenticated");
    return usuario;
  }, [publishSession]);

  useLayoutEffect(() => {
    const owner = new AbortController();
    lifetime.current = owner;
    return () => {
      lifetime.current = null;
      pendingGetMe.current = null;
      // End pre-dispatch waits. Sent auth requests still settle normally.
      owner.abort();
      if (!getSessionTransition()) invalidateSession();
    };
  }, []);

  useLayoutEffect(() => {
    function handleAuthExpired() {
      const { pathname, search, hash } = window.location;
      const currentPath = `${pathname}${search}${hash}`;
      const redirectTarget = pathname === "/login" ? "/login?expired=1" : `/login?expired=1&redirect=${encodeURIComponent(currentPath)}`;

      const priorUserId = currentSession.current.usuario?.id;
      if (priorUserId) void resetCalendarOffer(priorUserId);
      pendingGetMe.current = null;
      publishSession(null, "expired");
      router.replace(redirectTarget);
    }

    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
  }, [publishSession, router]);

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
