import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import type { DiaPlanoBiblico } from "@/types/planoBiblico";

export function ReadingHero({ dia, totalDias, action }: { dia: DiaPlanoBiblico; totalDias: number; action: ReactNode }) {
  return (
    <section className="sp-reading-hero">
      <div className="sp-reading-hero-content">
        <div className="sp-reading-kicker"><Icon name="book" /><span>Leitura do dia {dia.dia}</span></div>
        <span className="sp-reading-day">Dia {dia.dia} de {totalDias}</span>
        <h2>{dia.leitura}</h2>
        {dia.salmoNumero != null && <p className="sp-reading-psalm">Salmo {dia.salmoNumero}</p>}
        <p className="sp-reading-status"><span aria-hidden="true" data-complete={dia.status === "concluido"} />{dia.status === "concluido" ? "Leitura concluída" : "Leitura pendente"}</p>
        <div className="sp-reading-action">{action}</div>
      </div>
    </section>
  );
}
