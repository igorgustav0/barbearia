export function formatPriceCents(cents: number | null): string {
  if (cents === null) return "A combinar";
  const reais = Math.floor(cents / 100);
  const centavos = String(cents % 100).padStart(2, "0");
  return `R$ ${reais},${centavos}`;
}
