"use client";

import { useState } from "react";

type Service = {
  id: string;
  name: string;
  priceCents: number | null;
  durationMinutes: number;
};

/** "3500" -> 3500; "" -> null (meaning "a combinar"). */
function parsePriceInput(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const cents = Math.round(Number(trimmed) * 100);
  return Number.isFinite(cents) ? cents : null;
}

/** 3500 -> "35.00"; null -> "" (so the input reads blank for "a combinar"). */
function priceToInputValue(cents: number | null): string {
  return cents === null ? "" : (cents / 100).toFixed(2);
}

export default function ServicesPanel({ initialServices }: { initialServices: Service[] }) {
  const [services, setServices] = useState<Service[]>(initialServices);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  function updateService(id: string, patch: Partial<Service>) {
    setServices((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    setSavedAt(null);
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/services", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(services),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(data?.error ?? "Não foi possível salvar os serviços.");
        return;
      }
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
                value={priceToInputValue(service.priceCents)}
                onChange={(event) =>
                  updateService(service.id, { priceCents: parsePriceInput(event.target.value) })
                }
                className="w-28 rounded border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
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
