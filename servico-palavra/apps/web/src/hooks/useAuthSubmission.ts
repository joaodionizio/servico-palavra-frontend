import { useLayoutEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api";

export function useAuthSubmission() {
  const active = useRef<{ controller: AbortController; clearTimers: () => void } | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);

  useLayoutEffect(() => () => {
    active.current?.clearTimers();
    active.current?.controller.abort();
    active.current = null;
  }, []);

  function start() {
    if (active.current) return null;

    const controller = new AbortController();
    const connecting = setTimeout(() => setProgress("Estamos conectando ao servidor."), 5_000);
    const delayed = setTimeout(() => setProgress("A conexão está demorando mais que o habitual."), 30_000);
    active.current = {
      controller,
      clearTimers() {
        clearTimeout(connecting);
        clearTimeout(delayed);
      }
    };
    setLoading(true);
    return controller.signal;
  }

  function finish(navigating = false) {
    if (!active.current) return;

    active.current.clearTimers();
    setProgress(null);
    if (!navigating) {
      active.current = null;
      setLoading(false);
    }
  }

  return { loading, progress, start, finish };
}

export function getAuthTransportErrorMessage(error: unknown) {
  if (error instanceof TypeError || error instanceof SyntaxError ||
    (error instanceof ApiError && [502, 503, 504].includes(error.status))) {
    return "Não foi possível confirmar a resposta do servidor. Tente novamente.";
  }
  return null;
}
