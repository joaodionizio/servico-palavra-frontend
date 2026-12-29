"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { reportClientEvent } from "@/lib/operationalDiagnostics";

export default function PageError({ reset }: { error: Error; reset: () => void }) {
  useEffect(() => { reportClientEvent("render_failure", {}); }, []);
  return (
    <main className="mx-auto max-w-lg p-8 text-center" role="alert">
      <p className="mb-4">Não foi possível carregar esta página. Tente novamente.</p>
      <Button onClick={reset}>Tentar novamente</Button>
    </main>
  );
}
