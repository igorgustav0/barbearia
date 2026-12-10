export interface BarberCandidate {
  barberId: string;
  appointmentCountOnDate: number;
}

/**
 * Picks the barber with the fewest appointments on the date.
 * Ties go to the first occurrence in `candidates`.
 * Returns null when there are no candidates.
 */
export function pickBarberForTantoFaz(
  candidates: BarberCandidate[],
): string | null {
  let best: BarberCandidate | null = null;
  for (const candidate of candidates) {
    // Strict "<" keeps the earlier candidate on ties.
    if (best === null || candidate.appointmentCountOnDate < best.appointmentCountOnDate) {
      best = candidate;
    }
  }
  return best === null ? null : best.barberId;
}
