import { formatDataCivil } from "@/lib/planoBiblico";

export function PlanEndDate({ date, className }: { date?: string; className?: string }) {
  if (!date) return null;
  return <p className={className}>Previsão de término <time className="font-semibold" dateTime={date}>{formatDataCivil(date)}</time></p>;
}
