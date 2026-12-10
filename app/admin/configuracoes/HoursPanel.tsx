"use client";

import { useState } from "react";
import { hhmmToMinutes, minutesToHHMM, weekdayNamePt } from "@/lib/time";

type HoursRow = {
  dayOfWeek: number;
  closed: boolean;
  openMinutes: number | null;
  closeMinutes: number | null;
};

const DEFAULT_OPEN = "09:00";
const DEFAULT_CLOSE = "18:00";

export default function HoursPanel({ initialHours }: { initialHours: HoursRow[] }) {
  const [rows, setRows] = useState<HoursRow[]>(initialHours);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  function updateRow(dayOfWeek: number, patch: Partial<HoursRow>) {
    setRows((prev) =>
      prev.map((row) => (row.dayOfWeek === dayOfWeek ? { ...row, ...patch } : row)),
    );
    setSavedAt(null);
  }

  function toggleClosed(dayOfWeek: number, closed: boolean) {
    const row = rows.find((r) => r.dayOfWeek === dayOfWeek);
    if (closed) {
      updateRow(dayOfWeek, { closed: true });
      return;
    }
    // Re-opening a day that had no previous hours needs a sane default so
    // the save validation (close > open) doesn't immediately fail.
    updateRow(dayOfWeek, {
      closed: false,
      openMinutes: row?.openMinutes ?? hhmmToMinutes(DEFAULT_OPEN),
      closeMinutes: row?.closeMinutes ?? hhmmToMinutes(DEFAULT_CLOSE),
    });
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/business-hours", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rows),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(data?.error ?? "Não foi possível salvar o horário.");
        return;
      }
      setSavedAt(Date.now());
    } catch {
      setError("Não foi possível salvar o horário.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold text-black dark:text-zinc-50">
        Horário de funcionamento
      </h2>

      <div className="flex flex-col gap-2 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
        {rows.map((row) => (
          <div
            key={row.dayOfWeek}
            className="flex flex-wrap items-center gap-3 border-b border-zinc-100 pb-2 last:border-0 last:pb-0 dark:border-zinc-900"
          >
            <span className="w-24 shrink-0 capitalize text-sm font-medium text-zinc-800 dark:text-zinc-200">
              {weekdayNamePt(row.dayOfWeek)}
            </span>

            <label className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
              <input
                type="checkbox"
                checked={!row.closed}
                onChange={(event) => toggleClosed(row.dayOfWeek, !event.target.checked)}
              />
              Aberto
            </label>

            {!row.closed && (
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={row.openMinutes !== null ? minutesToHHMM(row.openMinutes) : ""}
                  onChange={(event) =>
                    updateRow(row.dayOfWeek, { openMinutes: hhmmToMinutes(event.target.value) })
                  }
                  className="rounded border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                />
                <span className="text-zinc-400">–</span>
                <input
                  type="time"
                  value={row.closeMinutes !== null ? minutesToHHMM(row.closeMinutes) : ""}
                  onChange={(event) =>
                    updateRow(row.dayOfWeek, { closeMinutes: hhmmToMinutes(event.target.value) })
                  }
                  className="rounded border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                />
              </div>
            )}
          </div>
        ))}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {savedAt && !error && (
        <p className="text-sm text-green-600">Horário salvo.</p>
      )}

      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className="self-start rounded bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
      >
        {saving ? "Salvando..." : "Salvar horários"}
      </button>
    </section>
  );
}
