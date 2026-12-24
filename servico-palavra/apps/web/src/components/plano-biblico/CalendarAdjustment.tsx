"use client";

import dynamic from "next/dynamic";
import { Button } from "@/components/ui/Button";
import { useCalendarAdjustment } from "@/hooks/useCalendarAdjustment";
import type { CalendarioAtrasosResumo } from "@/types/planoBiblico";

const CalendarAdjustmentDialog = dynamic(
  () => import("./CalendarAdjustmentDialog").then((module) => module.CalendarAdjustmentDialog),
  { ssr: false, loading: () => <p role="status" className="text-sm">Carregando diálogo do calendário…</p> }
);

type Props = {
  userId: string;
  planId: string;
  manual?: boolean;
  disabled?: boolean;
  atrasos?: CalendarioAtrasosResumo;
  refresh: (isCurrent: () => boolean) => Promise<void>;
};

export function CalendarAdjustment({ userId, planId, manual, disabled = false, refresh, atrasos }: Props) {
  const flow = useCalendarAdjustment({ userId, planId, enabled: !disabled, refresh, ...atrasos });

  return (<>
    {manual && <Button type="button" variant="secondary" aria-haspopup="dialog" disabled={disabled || flow.cooldown} onClick={flow.open}>
      Reajustar calendário
    </Button>}
    {flow.step.kind !== "closed" && <CalendarAdjustmentDialog flow={flow} />}
  </>);
}
