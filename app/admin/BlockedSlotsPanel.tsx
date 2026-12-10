"use client";

import { useEffect, useState, type FormEvent } from "react";
import { hhmmToMinutes, minutesToHHMM } from "@/lib/time";

type Barber = { id: string; name: string };

type BlockedSlot = {
  id: string;
  date: string; // ISO datetime string, as serialized over JSON
  startMinutes: number;
  endMinutes: number;
  reason: string | null;
};

/** "2026-12-10T00:00:00.000Z" -> "10/12/2026" */
function formatDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

export default function BlockedSlotsPanel({ barbers }: { barbers: Barber[] }) {
  const [barberId, setBarberId] = useState(barbers[0]?.id ?? "");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [reason, setReason] = useState("");
  const [slots, setSlots] = useState<BlockedSlot[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Bumped after a successful create/delete to re-trigger the fetch effect
  // below.
  const [refreshToken, setRefreshToken] = useState(0);

  // No top-level synchronous setState call here: when barberId is set, the
  // first statement inside the IIFE is the `await fetch(...)`, so every
  // setState below only runs in a microtask after the effect body itself
  // has already returned.
  useEffect(() => {
    let cancelled = false;

    if (barberId) {
      (async () => {
        const response = await fetch(
          `/api/admin/blocked-slots?barberId=${encodeURIComponent(barberId)}`,
        );
        if (!cancelled && response.ok) {
          const data = await response.json();
          setSlots(data.blockedSlots ?? []);
        }
      })();
    }

    return () => {
      cancelled = true;
    };
  }, [barberId, refreshToken]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!barberId || !date || !startTime || !endTime) {
      setError("Preencha barbeiro, data e horários.");
      return;
    }

    const startMinutes = hhmmToMinutes(startTime);
    const endMinutes = hhmmToMinutes(endTime);
    if (endMinutes <= startMinutes) {
      setError("O horário final deve ser depois do horário inicial.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/admin/blocked-slots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          barberId,
          date,
          startMinutes,
          endMinutes,
          reason: reason.trim() || undefined,
        }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(data?.error ?? "Não foi possível bloquear o horário.");
        return;
      }

      setDate("");
      setStartTime("");
      setEndTime("");
      setReason("");
      setRefreshToken((t) => t + 1);
    } finally {
      setSubmitting(false);
    }
  }

  async function removeSlot(id: string) {
    setError(null);
    const response = await fetch(`/api/admin/blocked-slots/${id}`, { method: "DELETE" });
    if (response.ok) {
      setRefreshToken((t) => t + 1);
    } else {
      setError("Não foi possível remover o bloqueio.");
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold text-black dark:text-zinc-50">Bloquear horário</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Reserve um horário para um cliente de ordem de chegada ou outro compromisso, sem criar um
        agendamento.
      </p>

      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800"
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="barberId" className="text-sm font-medium">
            Barbeiro
          </label>
          <select
            id="barberId"
            value={barberId}
            onChange={(event) => setBarberId(event.target.value)}
            className="rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
          >
            {barbers.map((barber) => (
              <option key={barber.id} value={barber.id}>
                {barber.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="date" className="text-sm font-medium">
              Data
            </label>
            <input
              id="date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="startTime" className="text-sm font-medium">
              Início
            </label>
            <input
              id="startTime"
              type="time"
              value={startTime}
              onChange={(event) => setStartTime(event.target.value)}
              className="rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="endTime" className="text-sm font-medium">
              Fim
            </label>
            <input
              id="endTime"
              type="time"
              value={endTime}
              onChange={(event) => setEndTime(event.target.value)}
              className="rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="reason" className="text-sm font-medium">
            Motivo (opcional)
          </label>
          <input
            id="reason"
            type="text"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Ex: cliente de ordem de chegada"
            className="rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
          />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="self-start rounded bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-black"
        >
          Bloquear
        </button>
      </form>

      <div>
        <h3 className="mb-2 text-sm font-semibold text-zinc-700 dark:text-zinc-300">
          Próximos horários bloqueados
        </h3>
        {slots.length === 0 ? (
          <p className="text-sm text-zinc-500">Nenhum horário bloqueado para este barbeiro.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {slots.map((slot) => (
              <li
                key={slot.id}
                className="flex items-center justify-between rounded border border-zinc-200 px-3 py-2 dark:border-zinc-800"
              >
                <span className="text-sm text-zinc-700 dark:text-zinc-300">
                  {formatDate(slot.date)} {minutesToHHMM(slot.startMinutes)}–
                  {minutesToHHMM(slot.endMinutes)}
                  {slot.reason ? ` · ${slot.reason}` : ""}
                </span>
                <button
                  type="button"
                  onClick={() => removeSlot(slot.id)}
                  className="text-sm font-medium text-red-600 hover:underline"
                >
                  Remover
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
