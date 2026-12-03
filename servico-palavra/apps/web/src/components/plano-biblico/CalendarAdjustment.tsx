"use client";

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { StatusNotice } from "@/components/ui/StatusNotice";
import { diferencaEmDiasCivis, formatDataCivil } from "@/lib/planoBiblico";
import type { CalendarioAtrasosResumo } from "@/types/planoBiblico";
import { useCalendarAdjustment } from "@/hooks/useCalendarAdjustment";
import type { CalendarSimulation } from "@/services/calendarAdjustmentService";

type Props = {
  userId: string;
  planId: string;
  manual?: boolean;
  disabled?: boolean;
  atrasos?: CalendarioAtrasosResumo;
  refresh: (isCurrent: () => boolean) => Promise<void>;
};

const pendingDescriptions = {
  status: "Consultando a situação do seu calendário…",
  simulation: "Preparando uma proposta para suas próximas leituras…",
  submitting: "Confirmando o reajuste do seu calendário…",
  reconciling: "Consultando o calendário para verificar o resultado da confirmação…",
  refreshing: "Atualizando o calendário e as leituras na página…"
} as const;

function CivilDate({ date }: { date: string }) {
  return <time dateTime={date}>{formatDataCivil(date)}</time>;
}

function Forecast({ simulation }: { simulation: CalendarSimulation }) {
  const difference = diferencaEmDiasCivis(simulation.situacao.dataFimPrevista, simulation.dataFimEstimada);
  const days = Math.abs(difference);
  const variation = difference === 0
    ? "A previsão de término permanece a mesma."
    : `${days} ${days === 1 ? "dia" : "dias"} a ${difference > 0 ? "mais" : "menos"} na previsão de término.`;

  return (
    <div>
      <dl className="grid grid-cols-2 divide-x divide-slate-200 rounded-2xl border border-slate-200 bg-slate-50 text-sm dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-900">
        <div className="px-3 py-3.5 sm:px-4">
          <dt className="font-semibold text-slate-600 dark:text-slate-300">Previsão atual</dt>
          <dd className="mt-1 text-base font-black tabular-nums text-[var(--sp-brand)] dark:text-sky-100">
            <CivilDate date={simulation.situacao.dataFimPrevista} />
          </dd>
        </div>
        <div className="px-3 py-3.5 sm:px-4">
          <dt className="font-semibold text-slate-600 dark:text-slate-300">Nova previsão</dt>
          <dd className="mt-1 text-base font-black tabular-nums text-[var(--sp-brand)] dark:text-sky-100">
            <CivilDate date={simulation.dataFimEstimada} />
          </dd>
        </div>
      </dl>
      <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{variation}</p>
    </div>
  );
}

export function CalendarAdjustment({ userId, planId, manual, disabled = false, refresh, atrasos }: Props) {
  const flow = useCalendarAdjustment({ userId, planId, enabled: !disabled, refresh, ...atrasos });
  const { step } = flow;
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const open = step.kind !== "closed";
  const locked = step.kind === "submitting" || step.kind === "refreshing";

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const previous = document.activeElement as HTMLElement | null;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previous?.isConnected && previous !== document.body) {
        previous.focus();
      } else {
        const heading = document.querySelector<HTMLElement>("main h1, main h2");
        heading?.setAttribute("tabindex", "-1");
        heading?.focus();
      }
    };
  }, [open]);

  useLayoutEffect(() => {
    if (step.kind !== "closed") headingRef.current?.focus();
  }, [step.kind]);

  let title = "Reajustar calendário";
  let description: ReactNode = null;
  let content: ReactNode = null;
  let actions: ReactNode = null;

  switch (step.kind) {
    case "choice": {
      const overdue = step.simulation.situacao.diasEmAtraso;
      const hasChanges = step.simulation.temAlteracoes;
      title = overdue > 0 && hasChanges ? "Vamos retomar sua caminhada?" : "Reajustar calendário";
      description = overdue > 0
        ? `Você tem ${overdue === 1 ? "1 dia" : `${overdue} dias`} de leitura em atraso. Deseja reorganizar seu calendário para continuar sua caminhada com a Palavra?`
        : "Você está em dia com suas leituras.";
      content = (<>
        {step.notice && <StatusNotice>{step.notice}</StatusNotice>}
        {hasChanges ? (
          <>
            <Forecast simulation={step.simulation} />
            <p className="text-sm text-slate-600 dark:text-slate-300">Suas leituras concluídas serão preservadas.</p>
          </>
        ) : <StatusNotice>Seu calendário está atualizado. Nenhum reajuste está disponível agora.</StatusNotice>}
      </>);
      actions = hasChanges ? (<>
        <Button type="button" onClick={() => flow.choose("adjust")}>Reajustar meu calendário</Button>
        <Button type="button" variant="secondary" onClick={() => flow.choose("keep")}>Manter calendário atual</Button>
      </>) : <Button type="button" onClick={flow.close}>Entendi</Button>;
      break;
    }
    case "adjust":
      title = "Confirmar reajuste";
      description = <>
        As leituras pendentes serão reorganizadas a partir de <CivilDate date={step.simulation.situacao.hoje} />, seguindo a ordem do seu plano. As leituras concluídas manterão suas datas.
      </>;
      content = <Forecast simulation={step.simulation} />;
      actions = (<>
        <Button type="button" onClick={flow.confirm}>Confirmar reajuste</Button>
        <Button type="button" variant="secondary" onClick={flow.back}>Voltar</Button>
      </>);
      break;
    case "keep":
      title = "Manter seu calendário?";
      description = "As datas das leituras permanecerão como estão. Você poderá reajustar seu calendário quando desejar na página do Plano Bíblico.";
      actions = (<>
        <Button type="button" onClick={flow.keep}>Manter meu calendário</Button>
        <Button type="button" variant="secondary" onClick={flow.back}>Voltar</Button>
      </>);
      break;
    case "failure":
      title = "Calendário indisponível";
      description = step.message;
      actions = <Button type="button" disabled={flow.cooldown} onClick={() => flow.retry(step.retry)}>
        {flow.cooldown ? "Aguarde para tentar novamente" : "Tentar novamente"}
      </Button>;
      break;
    case "uncertain":
      title = "Verificar o reajuste";
      description = "A confirmação ficou sem resposta. Consultamos o calendário atual, mas ainda não foi possível confirmar o resultado do envio.";
      content = <StatusNotice>
        A previsão registrada é <CivilDate date={step.situation.dataFimPrevista} />.{" "}
        {step.canReplay ? "Se você reenviar, a API pode aplicar a proposta que você já confirmou." : "A proposta anterior pertence a outra data civil. Você pode consultar a proposta atual."}
      </StatusNotice>;
      actions = <Button type="button" onClick={flow.verify}>{step.canReplay ? "Reenviar confirmação" : "Ver proposta atual"}</Button>;
      break;
    case "success":
      title = "Tudo pronto";
      description = step.message;
      content = step.refreshFailed && <StatusNotice>O reajuste foi salvo. Ainda não foi possível atualizar os dados exibidos.</StatusNotice>;
      actions = (<>
        {step.refreshFailed && <Button type="button" onClick={() => flow.retry("refresh")}>Atualizar dados</Button>}
        <Button type="button" variant={step.refreshFailed ? "secondary" : "primary"} onClick={flow.close}>Concluir</Button>
      </>);
      break;
    case "closed":
      break;
    default:
      description = <span role="status">{pendingDescriptions[step.kind]}</span>;
  }

  return (<>
    {manual && <Button type="button" variant="secondary" aria-haspopup="dialog" disabled={disabled || flow.cooldown} onClick={flow.open}>
      Reajustar calendário
    </Button>}
    {open && (
      <dialog
        ref={dialogRef}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onCancel={(event) => { event.preventDefault(); flow.close(); }}
        className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto overscroll-contain rounded-[var(--sp-radius-card)] border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-[#003366]/65 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
      >
        <div className="space-y-4 p-5 sm:space-y-5 sm:p-7">
          <div className="flex items-start justify-between gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-[var(--sp-brand)] dark:bg-sky-200/10 dark:text-sky-100" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="5" width="18" height="16" rx="2" />
                <path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2" />
              </svg>
            </span>
            <Button type="button" variant="ghost" onClick={flow.close} disabled={locked} aria-label="Fechar diálogo do calendário" className="min-h-11 px-3">
              Fechar
            </Button>
          </div>
          <div>
            <h2 ref={headingRef} id={titleId} tabIndex={-1} className="text-2xl font-black tracking-tight text-[var(--sp-brand)] outline-none sm:text-3xl dark:text-sky-100">
              {title}
            </h2>
            <p id={descriptionId} className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
              {description}
            </p>
          </div>
          {content}
          {actions && <div className={step.kind === "choice" && step.simulation.temAlteracoes
            ? "grid gap-2 sm:grid-cols-2"
            : "flex flex-col gap-2 sm:flex-row sm:flex-wrap"}>{actions}</div>}
        </div>
      </dialog>
    )}
  </>);
}
