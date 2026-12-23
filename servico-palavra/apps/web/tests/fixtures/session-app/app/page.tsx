"use client";

import { useEffect, useState } from "react";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { api } from "@/lib/api";

declare global {
  interface Window {
    sessionActions: ReturnType<typeof useAuth>;
    sessionWork: Record<string, Promise<unknown>>;
    sessionApi: typeof api;
    sessionBodies: Map<string, () => void>;
    sessionRequests: string[];
  }
}

function Probe() {
  const auth = useAuth();
  useEffect(() => {
    window.sessionActions = auth;
    window.sessionApi = api;
    window.sessionWork ??= {};
  }, [auth]);

  return <output aria-label="Sessão" data-status={auth.status} data-failure={auth.failure?.kind}>{auth.usuario?.nome ?? auth.status}</output>;
}

export default function Page() {
  const [provider, setProvider] = useState(0);
  return (
    <>
      <button onClick={() => setProvider((value) => value + 1)}>Remontar provider</button>
      <AuthProvider key={provider}><Probe /></AuthProvider>
    </>
  );
}
