"use client";

import { useRouter } from "next/navigation";
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getMe, login, logout, register, updateMe } from "@/lib/auth";
import { AUTH_EXPIRED_EVENT, clearCsrfToken } from "@/lib/api";
import type { LoginPayload, RegisterPayload, UpdateProfilePayload, Usuario } from "@/types/auth";

type AuthStatus = "idle" | "loading" | "authenticated" | "unauthenticated";

type AuthContextValue = {
  usuario: Usuario | null;
  loading: boolean;
  status: AuthStatus;
  refreshUsuario: (options?: { force?: boolean }) => Promise<Usuario | null>;
  ensureUsuario: () => Promise<Usuario>;
  signIn: (payload: LoginPayload) => Promise<Usuario>;
  signUp: (payload: RegisterPayload) => Promise<Usuario>;
  updateProfile: (payload: UpdateProfilePayload) => Promise<Usuario>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
let pendingGetMeRequest: Promise<Usuario | null> | null = null;

function clearPendingGetMeRequest() {
  pendingGetMeRequest = null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [status, setStatus] = useState<AuthStatus>("idle");

  const refreshUsuario = useCallback(async (options: { force?: boolean } = {}) => {
    if (!options.force && usuario && status === "authenticated") {
      return usuario;
    }

    if (!options.force && status === "unauthenticated") {
      return null;
    }

    if (!options.force && pendingGetMeRequest) {
      return pendingGetMeRequest;
    }

    if (status !== "authenticated") {
      setStatus("loading");
    }

    const request = getMe()
      .then((currentUsuario) => {
        setUsuario(currentUsuario);
        setStatus("authenticated");
        return currentUsuario;
      })
      .catch(() => {
        setUsuario(null);
        setStatus("unauthenticated");
        return null;
      })
      .finally(() => {
        if (pendingGetMeRequest === request) {
          clearPendingGetMeRequest();
        }
      });

    pendingGetMeRequest = request;
    return request;
  }, [status, usuario]);

  const ensureUsuario = useCallback(async () => {
    const currentUsuario = await refreshUsuario();

    if (!currentUsuario) {
      throw new Error("Usuario nao autenticado.");
    }

    return currentUsuario;
  }, [refreshUsuario]);

  const signIn = useCallback(async (payload: LoginPayload) => {
    const response = await login(payload);
    clearPendingGetMeRequest();
    setUsuario(response.usuario);
    setStatus("authenticated");
    return response.usuario;
  }, []);

  const signUp = useCallback(async (payload: RegisterPayload) => {
    const response = await register(payload);
    const currentUsuario = await getMe().catch(() => response.usuario);
    clearPendingGetMeRequest();
    setUsuario(currentUsuario);
    setStatus("authenticated");
    return currentUsuario;
  }, []);

  const updateProfile = useCallback(async (payload: UpdateProfilePayload) => {
    const currentUsuario = await updateMe(payload);
    setUsuario(currentUsuario);
    setStatus("authenticated");
    return currentUsuario;
  }, []);

  const signOut = useCallback(async () => {
    await logout().catch(() => undefined);
    clearPendingGetMeRequest();
    clearCsrfToken();
    setUsuario(null);
    setStatus("unauthenticated");
  }, []);

  useEffect(() => {
    function handleAuthExpired() {
      const { pathname, search, hash } = window.location;
      const currentPath = `${pathname}${search}${hash}`;
      const redirectTarget = currentPath.startsWith("/login") ? "/login?expired=1" : `/login?expired=1&redirect=${encodeURIComponent(currentPath)}`;

      clearPendingGetMeRequest();
      clearCsrfToken();
      setUsuario(null);
      setStatus("unauthenticated");
      router.replace(redirectTarget);
    }

    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);

    return () => {
      window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    };
  }, [router]);

  const value = useMemo(
    () => ({ usuario, loading: status === "loading", status, refreshUsuario, ensureUsuario, signIn, signUp, updateProfile, signOut }),
    [ensureUsuario, refreshUsuario, signIn, signOut, signUp, status, updateProfile, usuario]
  );

  return createElement(AuthContext.Provider, { value }, children);
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth deve ser usado dentro de AuthProvider.");
  }

  return context;
}
