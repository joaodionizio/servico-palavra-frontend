import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import type { DiaPlanoBiblico } from "@/types/planoBiblico";

function dateLabel(value?: string) {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return match ? `${match[3]}/${match[2]}` : value;
}

export function UpcomingReadings({ dias, todayId, onToggle, pendingId }: {
  dias: DiaPlanoBiblico[]; todayId?: string; onToggle?: (dia: DiaPlanoBiblico) => void; pendingId?: string | null;
}) {
  return (
    <Card className="sp-upcoming">
      <h2>Próximas leituras</h2>
      {dias.length === 0 ? <p>Nenhuma leitura disponível.</p> : (
        <ul>
          {dias.map(dia => {
            const completed = dia.status === "concluido";
            const date = dateLabel(dia.dataPrevista ?? dia.data);
            return (
              <li key={dia.id} data-day={dia.dia} data-today={dia.id === todayId}>
                {date ? <time className="sp-reading-date" dateTime={dia.dataPrevista ?? dia.data}><small>Data</small><b>{date}</b></time>
                  : <span className="sp-reading-date"><small>Dia</small><b>{dia.dia}</b></span>}
                <span className="sp-upcoming-copy"><strong>{dia.leitura}</strong><small>{dia.id === todayId ? "Hoje" : completed ? "Concluída" : "Pendente"}</small></span>
                {onToggle ? <button type="button" className="sp-complete-control" aria-label={`${completed ? "Desmarcar" : "Concluir"} leitura: ${dia.leitura}`} aria-pressed={completed} aria-busy={pendingId === dia.id} disabled={Boolean(pendingId)} onClick={() => onToggle(dia)}>
                    {pendingId === dia.id ? <><span className="ui-button-spinner" aria-hidden="true" /><span className="sr-only">Salvando</span></> : completed && <Icon name="check" />}
                  </button> : <span className="sp-reading-state">{completed ? "Concluída" : "Pendente"}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
