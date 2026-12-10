const WEEKDAYS_PT = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export function minutesToHHMM(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function weekdayNamePt(dayOfWeek: number): string {
  return WEEKDAYS_PT[dayOfWeek];
}

/** "2026-12-10T00:00:00.000Z" or "2026-12-10" -> "10/12/2026". */
export function formatDateBr(dateStr: string): string {
  const [year, month, day] = dateStr.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}
