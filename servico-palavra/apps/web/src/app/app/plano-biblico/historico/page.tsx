"use client";

import { useEffect, useState } from "react";
import { PlanEndDate } from "@/components/plano-biblico/PlanEndDate";
import { MonthlySchedule } from "@/components/plano-biblico/MonthlySchedule";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StatusNotice } from "@/components/ui/StatusNotice";
import { formatPlanoDuracao } from "@/lib/planoBiblico";
import { getCronograma, getHistoricoPlanos } from "@/services/biblePlanService";
import type { DiaPlanoBiblico, PlanoBiblico } from "@/types/planoBiblico";

function CronogramaHistorico({ planoId }: { planoId: string }) {
  const [dias, setDias] = useState<DiaPlanoBiblico[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let mounted = true;
    void getCronograma(planoId).then(
      (result) => { if (mounted) setDias(result); },
      () => { if (mounted) setFailed(true); }
    );
    return () => { mounted = false; };
  }, [planoId, attempt]);

  if (failed) {
    return (
      <div className="grid gap-3">
        <StatusNotice variant="error">Não foi possível carregar as leituras deste plano.</StatusNotice>
        <Button className="justify-self-start" onClick={() => {
          setFailed(false);
          setAttempt((value) => value + 1);
        }}>Tentar novamente</Button>
      </div>
    );
  }
  return dias === null
    ? <StatusNotice>Carregando leituras do plano…</StatusNotice>
    : dias.length > 0 ? <MonthlySchedule dias={dias} /> : <StatusNotice>Este plano não tem leituras registradas.</StatusNotice>;
}

export default function HistoricoPlanoBiblicoPage() {
  const [planos, setPlanos] = useState<PlanoBiblico[] | null>(null);
  const [planoId, setPlanoId] = useState("");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let mounted = true;
    void getHistoricoPlanos().then(
      (result) => {
        if (mounted) {
          setPlanos(result);
          setPlanoId(result[0]?.id ?? "");
        }
      },
      () => { if (mounted) setFailed(true); }
    );
    return () => { mounted = false; };
  }, [attempt]);

  return (
    <div className="mx-auto grid max-w-5xl gap-5">
      <Card>
        <LinkButton href="/app/plano-biblico" variant="secondary">Voltar ao Plano Bíblico</LinkButton>
        <h1 className="mt-4 text-3xl font-black text-[var(--sp-brand)] dark:text-sky-100">Histórico de planos</h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-slate-300">Consulte as leituras e conclusões dos seus planos substituídos.</p>
        {planos && planos.length > 0 && (
          <label className="mt-4 grid gap-2 text-sm font-semibold text-[var(--sp-brand)] dark:text-sky-100">
            Plano substituído
            <select
              className="w-full max-w-full rounded-xl border border-slate-300 bg-white p-3 dark:border-slate-600 dark:bg-slate-900"
              value={planoId}
              onChange={(event) => setPlanoId(event.target.value)}
            >
              {planos.map((plano) => (
                <option key={plano.id} value={plano.id}>
                  {plano.nome} · {formatPlanoDuracao(plano)}{plano.dataInicio && ` · ${plano.dataInicio.split("-").reverse().join("/")}`}
                </option>
              ))}
            </select>
          </label>
        )}
        <PlanEndDate date={planos?.find((plano) => plano.id === planoId)?.dataFimPrevista} className="mt-3 text-sm text-slate-600 dark:text-slate-300" />
      </Card>
      {failed ? (
        <div className="grid gap-3">
          <StatusNotice variant="error">Não foi possível carregar o histórico dos planos.</StatusNotice>
          <Button className="justify-self-start" onClick={() => {
            setFailed(false);
            setAttempt((value) => value + 1);
          }}>Tentar novamente</Button>
        </div>
      ) : planos === null ? (
        <StatusNotice>Carregando histórico…</StatusNotice>
      ) : planos.length === 0 ? (
        <StatusNotice>Você ainda não tem planos substituídos.</StatusNotice>
      ) : (
        <CronogramaHistorico key={planoId} planoId={planoId} />
      )}
    </div>
  );
}
