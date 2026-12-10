"use client";

import { useEffect, useState, type FormEvent } from "react";
import { formatDateBr, minutesToHHMM } from "@/lib/time";

type Barber = { id: string; name: string; active: boolean };

type DayOff = { id: string; date: string }; // date: ISO datetime string, as serialized over JSON

type ExistingAppointment = {
  id: string;
  clientName: string;
  startMinutes: number;
  service: { name: string };
};

export default function BarbersPanel({ initialBarbers }: { initialBarbers: Barber[] }) {
  const [barbers, setBarbers] = useState<Barber[]>(initialBarbers);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  function updateBarber(id: string, patch: Partial<Barber>) {
    setBarbers((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
    setSavedAt(null);
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/barbers", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(barbers),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(data?.error ?? "Não foi possível salvar os barbeiros.");
        return;
      }
      setSavedAt(Date.now());
    } catch {
      setError("Não foi possível salvar os barbeiros.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold text-black dark:text-zinc-50">Barbeiros</h2>

      <div className="flex flex-col gap-4">
        {barbers.map((barber) => (
          <div
            key={barber.id}
            className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800"
          >
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={barber.name}
                onChange={(event) => updateBarber(barber.id, { name: event.target.value })}
                className="flex-1 rounded border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
              />
              <label className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
                <input
                  type="checkbox"
                  checked={barber.active}
                  onChange={(event) => updateBarber(barber.id, { active: event.target.checked })}
                />
                Ativo
              </label>
            </div>

            <DaysOffEditor barberId={barber.id} />
          </div>
        ))}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {savedAt && !error && <p className="text-sm text-green-600">Barbeiros salvos.</p>}

      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className="self-start rounded bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
      >
        {saving ? "Salvando..." : "Salvar barbeiros"}
      </button>
    </section>
  );
}

/** A barber's own days-off list + add/remove form. Add/remove are each
 * immediate (their own fetch call), independent of the barber-rename
 * section's "Salvar barbeiros" button above. */
function DaysOffEditor({ barberId }: { barberId: string }) {
  const [daysOff, setDaysOff] = useState<DayOff[]>([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<ExistingAppointment[] | null>(null);
  // Bumped after a successful add/remove to re-trigger the fetch effect
  // below.
  const [refreshToken, setRefreshToken] = useState(0);

  // No top-level synchronous setState call here: the first statement inside
  // the IIFE is the `await fetch(...)` itself (same pattern as
  // BlockedSlotsPanel's effect).
  useEffect(() => {
    let cancelled = false;

    (async () => {
      const response = await fetch(`/api/admin/barbers/${barberId}/days-off`);
      if (!cancelled && response.ok) {
        const data = await response.json();
        setDaysOff(data.daysOff ?? []);
      }
      if (!cancelled) setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [barberId, refreshToken]);

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    if (!date) return;

    setSubmitting(true);
    setError(null);
    setWarning(null);
    try {
      const response = await fetch(`/api/admin/barbers/${barberId}/days-off`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(data?.error ?? "Não foi possível adicionar a folga.");
        return;
      }

      const data = await response.json();
      if (Array.isArray(data.existingAppointments) && data.existingAppointments.length > 0) {
        setWarning(data.existingAppointments);
      }
      setDate("");
      setRefreshToken((t) => t + 1);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemove(dayOff: DayOff) {
    setError(null);
    const response = await fetch(
      `/api/admin/barbers/${barberId}/days-off?date=${dayOff.date.slice(0, 10)}`,
      { method: "DELETE" },
    );
    if (response.ok) {
      setRefreshToken((t) => t + 1);
    } else {
      setError("Não foi possível remover a folga.");
    }
  }

  return (
    <div className="mt-3 flex flex-col gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-900">
      <h3 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">Dias de folga</h3>

      <form onSubmit={handleAdd} className="flex flex-wrap items-center gap-2">
        <input
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className="rounded border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
        />
        <button
          type="submit"
          disabled={submitting || !date}
          className="rounded bg-zinc-800 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-200 dark:text-black"
        >
          Adicionar
        </button>
      </form>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {warning && (
        <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300">
          <p className="font-medium">
            Atenção: já existem agendamentos nesse dia para esse barbeiro (não foram alterados):
          </p>
          <ul className="mt-1 list-disc pl-4">
            {warning.map((appt) => (
              <li key={appt.id}>
                {appt.clientName} · {appt.service.name} às {minutesToHHMM(appt.startMinutes)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-zinc-500">Carregando...</p>
      ) : daysOff.length === 0 ? (
        <p className="text-sm text-zinc-500">Nenhuma folga agendada.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {daysOff.map((dayOff) => (
            <li
              key={dayOff.id}
              className="flex items-center justify-between rounded border border-zinc-200 px-3 py-1.5 text-sm dark:border-zinc-800"
            >
              <span className="text-zinc-700 dark:text-zinc-300">{formatDateBr(dayOff.date)}</span>
              <button
                type="button"
                onClick={() => handleRemove(dayOff)}
                className="text-sm font-medium text-red-600 hover:underline"
              >
                Remover
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
