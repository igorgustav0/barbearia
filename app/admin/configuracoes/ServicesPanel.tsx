"use client";

import { useState } from "react";

type Service = {
  id: string;
  name: string;
  priceCents: number | null;
  durationMinutes: number;
};

type PriceParse = { ok: true; cents: number | null } | { ok: false };

/**
 * Parses the admin's typed price into cents. Accepts "," or "." as the
 * decimal separator (Brazilians write "35,00"), up to 2 decimal places.
 * - "" (blank)        -> { ok: true, cents: null }  ("a combinar", on purpose)
 * - "35" / "35,5" / "35.50" -> { ok: true, cents: 3500 / 3550 / 3550 }
 * - anything else ("abc", "35,00,0", "-5", "1.234,50") -> { ok: false }
 * Never silently turns an unparseable value into null.
 */
function parsePriceInput(value: string): PriceParse {
  const trimmed = value.trim();
  if (trimmed === "") return { ok: true, cents: null };
  if (!/^\d+([.,]\d{1,2})?$/.test(trimmed)) return { ok: false };
  const [whole, fraction = ""] = trimmed.split(/[.,]/);
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? { ok: true, cents } : { ok: false };
}

/** 3500 -> "35,00"; null -> "" (so the input reads blank for "a combinar"). */
function priceToInputValue(cents: number | null): string {
  return cents === null ? "" : (cents / 100).toFixed(2).replace(".", ",");
}

const PRICE_ERROR = "Preço inválido. Use por exemplo 35,00 — ou deixe vazio para \"A combinar\".";

export default function ServicesPanel({ initialServices }: { initialServices: Service[] }) {
  const [services, setServices] = useState<Service[]>(initialServices);
  // The price inputs hold the raw text the admin is typing, per service id.
  // They are NOT re-derived from `priceCents` on each keystroke (that used to
  // reformat "5" into "5.00" mid-typing); text -> cents only happens on save.
  const [priceInputs, setPriceInputs] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialServices.map((s) => [s.id, priceToInputValue(s.priceCents)])),
  );
  // Service ids whose price failed validation on the last save attempt.
  const [priceErrors, setPriceErrors] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  function updateService(id: string, patch: Partial<Service>) {
    setServices((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    setSavedAt(null);
  }

  function updatePriceInput(id: string, value: string) {
    setPriceInputs((prev) => ({ ...prev, [id]: value }));
    setPriceErrors((prev) => ({ ...prev, [id]: false }));
    setSavedAt(null);
  }

  async function handleSave() {
    setError(null);

    // Validate every price first. If any row's price is unparseable, flag
    // that row and submit nothing — the save is a single request for all
    // services, so one bad row blocks the whole save until it's fixed.
    const nextErrors: Record<string, boolean> = {};
    const payload: Service[] = [];
    for (const service of services) {
      const parsed = parsePriceInput(priceInputs[service.id] ?? "");
      if (!parsed.ok) {
        nextErrors[service.id] = true;
      } else {
        payload.push({ ...service, priceCents: parsed.cents });
      }
    }
    setPriceErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setError("Corrija os preços marcados antes de salvar.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/admin/services", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(data?.error ?? "Não foi possível salvar os serviços.");
        return;
      }
      setServices(payload);
      // Normalize the inputs to the saved value (e.g. "35" -> "35,00").
      setPriceInputs(
        Object.fromEntries(payload.map((s) => [s.id, priceToInputValue(s.priceCents)])),
      );
      setSavedAt(Date.now());
    } catch {
      setError("Não foi possível salvar os serviços.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold text-black dark:text-zinc-50">Serviços</h2>

      <div className="flex flex-col gap-2 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
        {services.map((service) => (
          <div
            key={service.id}
            className="flex flex-wrap items-center gap-3 border-b border-zinc-100 pb-2 last:border-0 last:pb-0 dark:border-zinc-900"
          >
            <input
              type="text"
              value={service.name}
              onChange={(event) => updateService(service.id, { name: event.target.value })}
              className="flex-1 min-w-[10rem] rounded border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            />

            <div className="flex items-center gap-1">
              <span className="text-sm text-zinc-500">R$</span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="A combinar"
                aria-invalid={priceErrors[service.id] ? true : undefined}
                value={priceInputs[service.id] ?? ""}
                onChange={(event) => updatePriceInput(service.id, event.target.value)}
                className={`w-28 rounded border px-2 py-1 text-sm dark:bg-zinc-900 ${
                  priceErrors[service.id]
                    ? "border-red-600"
                    : "border-zinc-300 dark:border-zinc-700"
                }`}
              />
            </div>

            <div className="flex items-center gap-1">
              <input
                type="number"
                min={1}
                step={5}
                value={service.durationMinutes}
                onChange={(event) =>
                  updateService(service.id, {
                    durationMinutes: Math.max(1, Number(event.target.value) || 1),
                  })
                }
                className="w-20 rounded border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
              />
              <span className="text-sm text-zinc-500">min</span>
            </div>

            {priceErrors[service.id] && (
              <p className="w-full text-sm text-red-600">{PRICE_ERROR}</p>
            )}
          </div>
        ))}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {savedAt && !error && <p className="text-sm text-green-600">Serviços salvos.</p>}

      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className="self-start rounded bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
      >
        {saving ? "Salvando..." : "Salvar serviços"}
      </button>
    </section>
  );
}
