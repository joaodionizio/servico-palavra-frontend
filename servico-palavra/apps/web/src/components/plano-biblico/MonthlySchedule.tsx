"use client";

import { useCallback, useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import type { DiaPlanoBiblico } from "@/types/planoBiblico";

type MonthlyScheduleProps = {
  dias: DiaPlanoBiblico[];
  onToggleDay?: (dia: DiaPlanoBiblico) => void;
  pendingDayId?: string | null;
};

type MonthGroup = {
  mes: number;
  dias: DiaPlanoBiblico[];
  concluidos: number;
  fase: string;
  resumo: string;
  status: "pendente" | "em andamento" | "concluido";
};

const GROUP_PRIORITY = [
  "Cartas Joaninas",
  "Evangelhos",
  "Cartas Apostólicas",
  "Pentateuco",
  "Históricos",
  "Profetas",
  "Sapienciais",
  "Deuterocanônicos"
];

const BOOK_GROUPS: Array<[string, string[]]> = [
  ["Cartas Joaninas", ["1 joao", "2 joao", "3 joao", "1a carta de sao joao", "2a carta de sao joao", "3a carta de sao joao", "primeira carta de sao joao", "segunda carta de sao joao", "terceira carta de sao joao"]],
  ["Evangelhos", ["mateus", "marcos", "lucas", "evangelho de sao joao", "evangelho segundo joao", "evangelho de joao", "sao joao"]],
  ["Cartas Apostólicas", ["atos dos apostolos", "atos", "romanos", "corintios", "galatas", "efesios", "filipenses", "colossenses", "tessalonicenses", "timoteo", "tito", "filemon", "hebreus", "tiago", "pedro", "judas", "apocalipse"]],
  ["Pentateuco", ["genesis", "exodo", "levitico", "numeros", "deuteronomio"]],
  ["Históricos", ["josue", "juizes", "rute", "samuel", "reis", "cronicas", "esdras", "neemias"]],
  ["Profetas", ["isaias", "jeremias", "lamentacoes", "ezequiel", "daniel", "oseias", "joel", "amos", "abdias", "jonas", "miqueias", "naum", "habacuc", "sofonias", "ageu", "zacarias", "malaquias"]],
  ["Sapienciais", ["jo", "proverbios", "eclesiastes", "cantico dos canticos"]],
  ["Deuterocanônicos", ["tobias", "judite", "ester", "sabedoria", "eclesiastico", "baruc", "macabeus"]]
];

function normalizeText(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// As alternativas são nomes fixos de livros. Preserve os limites de palavra
// para distinguir, por exemplo, Jó de João e Eclesiastes de Eclesiástico.
const groupPatterns = BOOK_GROUPS.map(([group, books]) => ({
  group,
  pattern: new RegExp(`(^|[^a-z0-9])(?:${books.map(book => book.replace(/\s+/g, "\\s+")).join("|")})([^a-z0-9]|$)`)
}));

function inferPhase(dias: DiaPlanoBiblico[]) {
  const groups = new Set<string>();

  for (const dia of dias) {
    const text = normalizeText(dia.leitura);
    for (const { group, pattern } of groupPatterns) {
      if (!groups.has(group) && pattern.test(text)) groups.add(group);
    }
  }

  // A classificação pastoral prioriza os livros reconhecidos pelo cronograma.
  // João e Salmos isolados também precisam de uma classificação legível.
  if (groups.size === 0) {
    for (const dia of dias) {
      for (const reference of dia.leitura.split(/[;,]/)) {
        const book = normalizeText(reference.trim()).replace(/\s+\d+.*$/, "");
        if (book === "joao") groups.add("Evangelhos");
        if (book === "salmos" || book === "salmo") groups.add("Sapienciais");
      }
    }
  }

  const ordered = GROUP_PRIORITY.filter((group) => groups.has(group));
  return formatPhaseLabel(ordered);
}

function formatPhaseLabel(groups: string[]) {
  if (groups.length === 0) {
    return "Leituras mistas";
  }

  if (groups.length === 1) {
    return groups[0];
  }

  if (groups.length === 2) {
    return `${groups[0]} e ${groups[1]}`;
  }

  return `${groups.slice(0, -1).join(", ")} e ${groups[groups.length - 1]}`;
}

function getMonthSummary(dias: DiaPlanoBiblico[]) {
  const unique = Array.from(
    new Set(
      dias
        .flatMap((dia) => dia.leitura.split(/[;,]/))
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 6)
    )
  );

  return unique.slice(0, 3).join("; ") || "Leituras do mês";
}

function getMonthStatus(concluidos: number, total: number): MonthGroup["status"] {
  if (concluidos === 0) {
    return "pendente";
  }

  if (concluidos >= total) {
    return "concluido";
  }

  return "em andamento";
}

function groupByMonth(dias: DiaPlanoBiblico[]) {
  const groups = new Map<number, DiaPlanoBiblico[]>();

  for (const dia of dias) {
    const mes = dia.mes ?? Math.max(1, Math.ceil(dia.dia / 30));
    const days = groups.get(mes);
    if (days) days.push(dia);
    else groups.set(mes, [dia]);
  }

  return Array.from(groups.entries())
    .sort(([a], [b]) => a - b)
    .map(([mes, groupDias]): MonthGroup => {
      const sorted = [...groupDias].sort((a, b) => a.dia - b.dia);
      const concluidos = sorted.filter(dia => dia.status === "concluido").length;
      return {
        mes,
        dias: sorted,
        concluidos,
        fase: inferPhase(sorted),
        resumo: getMonthSummary(sorted),
        status: getMonthStatus(concluidos, sorted.length)
      };
    });
}

function groupIntoSections(groups: MonthGroup[]) {
  const sections: MonthGroup[][] = [];

  for (let index = 0; index < groups.length; index += 6) {
    sections.push(groups.slice(index, index + 6));
  }

  return sections;
}

function getDominantPhase(groups: MonthGroup[]) {
  return inferPhase(groups.flatMap(group => group.dias));
}

function getStatusLabel(status: MonthGroup["status"]) {
  if (status === "concluido") {
    return "Concluído";
  }

  if (status === "em andamento") {
    return "Em andamento";
  }

  return "Pendente";
}

export function MonthlySchedule({ dias, onToggleDay, pendingDayId }: MonthlyScheduleProps) {
  const groups = useMemo(() => groupByMonth(dias), [dias]);
  const sections = useMemo(() => groupIntoSections(groups).map(section => ({
    section, phase: getDominantPhase(section)
  })), [groups]);
  const [selectedMonthNumber, setSelectedMonthNumber] = useState<number | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<number[]>([]);
  const closeMonth = useCallback(() => setSelectedMonthNumber(null), []);
  const selectedMonth = groups.find((group) => group.mes === selectedMonthNumber) ?? null;


  if (dias.length === 0) {
    return <Card className="text-gray-500 dark:text-slate-300">Nenhuma leitura foi gerada para este plano.</Card>;
  }

  return (
    <>
      <div className="space-y-9 sm:space-y-12 lg:space-y-14">
        {sections.map(({ section, phase }) => {
          const firstMonth = section[0]?.mes ?? 1;
          const lastMonth = section[section.length - 1]?.mes ?? firstMonth;
          const title = `Meses ${firstMonth} ao ${lastMonth}: ${phase}`;

          const collapsed = collapsedSections.includes(firstMonth) || (firstMonth !== 1 && !collapsedSections.includes(-firstMonth));
          return (
            <section key={`${firstMonth}-${lastMonth}`} className="sp-month-section space-y-5 sm:space-y-8" data-collapsed={collapsed}>
              <button type="button" className="sp-month-toggle" aria-expanded={!collapsed} aria-controls={`month-section-${firstMonth}`}
                onClick={() => setCollapsedSections(previous => {
                  const marker = firstMonth === 1 ? firstMonth : -firstMonth;
                  return previous.includes(marker) ? previous.filter(item => item !== marker) : [...previous, marker];
                })}>
                <span><strong>Meses {firstMonth} ao {lastMonth}</strong><small>{phase}</small></span>
                <Icon name="down" />
              </button>
              <div className="sp-month-title grid items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
                <div className="hidden h-px bg-[#FFCC00] md:block" />
                <h2 className="break-words text-center text-xl font-black uppercase tracking-wider text-[var(--sp-brand)] sm:text-2xl md:text-3xl md:tracking-widest dark:text-sky-100">{title}</h2>
                <div className="hidden h-px bg-[#FFCC00] md:block" />
              </div>
              <div id={`month-section-${firstMonth}`} className="sp-month-grid grid gap-4 sm:gap-6 md:grid-cols-2 xl:grid-cols-3">
                {section.map((group) => (
                  <button
                    key={group.mes}
                    className="ui-card card-hover group relative min-h-52 min-w-0 overflow-hidden border border-slate-200/70 bg-[#FDFDFB] p-5 text-left sm:min-h-60 sm:p-7 dark:border-slate-700 dark:bg-slate-900/70"
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => setSelectedMonthNumber(group.mes)}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-lg font-black uppercase tracking-wider text-[var(--sp-brand)] sm:text-xl dark:text-sky-100">Mês {group.mes}</p>
                        <p className="mt-2 break-words text-sm font-bold uppercase tracking-wider text-[var(--sp-auth-text-gold)]">{group.fase}</p>
                      </div>
                      <span className="mt-1 h-3 w-3 shrink-0 rotate-45 bg-[#FFCC00]" aria-hidden />
                    </div>
                    <div className="mt-5 border-t border-gray-100 pt-5 dark:border-slate-800">
                      <p className="min-h-14 break-words text-base leading-relaxed text-gray-500 dark:text-slate-300">{group.resumo}</p>
                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                        <Badge>{getStatusLabel(group.status)}</Badge>
                        <span className="rounded-xl bg-blue-50 px-3 py-2 text-sm font-bold text-[var(--sp-brand)] dark:bg-sky-200/10 dark:text-sky-100">
                          {group.concluidos}/{group.dias.length} dias
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {selectedMonth && (
        <Modal labelledBy="month-schedule-title" describedBy="month-schedule-description" onClose={closeMonth} initialFocusSelector="[data-dialog-close='true']">
          <div>
            <div className="border-b border-gray-100 p-5 sm:p-6 md:p-8 dark:border-slate-800">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-bold uppercase tracking-widest text-[var(--sp-auth-text-gold)]">Mês {selectedMonth.mes}</p>
                  <h2 id="month-schedule-title" className="mt-2 break-words text-2xl font-black text-[var(--sp-brand)] sm:text-3xl dark:text-sky-100">
                    {selectedMonth.fase}
                  </h2>
                  <p id="month-schedule-description" className="mt-2 break-words text-gray-500 dark:text-slate-300">{selectedMonth.resumo}</p>
                </div>
                <Button data-dialog-close="true" variant="secondary" type="button" onClick={closeMonth} className="w-full shrink-0 sm:w-auto">
                  Fechar
                </Button>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Badge>{getStatusLabel(selectedMonth.status)}</Badge>
                <span className="rounded-xl bg-blue-50 px-3 py-2 text-sm font-bold text-[var(--sp-brand)] dark:bg-sky-200/10 dark:text-sky-100">
                  {selectedMonth.concluidos}/{selectedMonth.dias.length} dias
                </span>
              </div>
            </div>
            <div>
              {selectedMonth.dias.map((dia) => (
                <div key={dia.id} className="grid gap-3 border-b border-gray-100 p-4 sm:p-5 last:border-0 md:grid-cols-[120px_1fr_170px] md:items-center dark:border-slate-800">
                  <div>
                    <strong className="text-[var(--sp-brand)] dark:text-sky-100">Dia {dia.dia}</strong>
                    {(dia.dataPrevista ?? dia.data) && <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-[var(--sp-text-muted)]">{dia.dataPrevista ?? dia.data}</p>}
                  </div>
                  <span className="break-words text-gray-500 dark:text-slate-300">{dia.leitura}</span>
                  <div className="flex flex-wrap items-center gap-2 md:justify-end">
                    <Badge>{dia.status === "concluido" ? "Concluído" : "Pendente"}</Badge>
                    {onToggleDay && (
                      <Button
                        className="px-3 py-2"
                        variant={dia.status === "concluido" ? "secondary" : "ghost"}
                        onClick={() => onToggleDay(dia)}
                        disabled={Boolean(pendingDayId)}
                        loading={pendingDayId === dia.id}
                        loadingLabel="Salvando"
                      >
                        {dia.status === "concluido" ? "Desmarcar" : "Concluir"}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
