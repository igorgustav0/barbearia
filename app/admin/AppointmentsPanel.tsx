"use client";

import { useEffect, useState } from "react";
import { minutesToHHMM } from "@/lib/time";

type StatusFilter = "PENDING" | "CONFIRMED" | "DECLINED";

type AppointmentRow = {
  id: string;
  clientName: string;
  clientPhone: string;
  date: string; // ISO datetime string, as serialized over JSON
  startMinutes: number;
  endMinutes: number;
  status: StatusFilter;
  barber: { id: string; name: string };
  service: { id: string; name: string };
};

const TABS: { value: StatusFilter; label: string }[] = [
  { value: "PENDING", label: "Pendentes" },
  { value: "CONFIRMED", label: "Confirmados" },
  { value: "DECLINED", label: "Recusados" },
];

/** "2026-12-10T00:00:00.000Z" -> "10/12/2026" */
function formatDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

export default function AppointmentsPanel() {
  const [tab, setTab] = useState<StatusFilter>("PENDING");
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Bumped after a successful confirm/decline to re-trigger the fetch effect
  // below (which re-reads from the server, rather than updating local state
  // optimistically, so the list always reflects what's actually in the
  // database).
  const [refreshToken, setRefreshToken] = useState(0);

  // No top-level synchronous setState call here: the first statement is the
  // `await fetch(...)`, so every setState below only runs in a microtask
  // after the effect body itself has already returned.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const response = await fetch(`/api/admin/appointments?status=${tab}`);
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!cancelled) {
          setAppointments(data.appointments ?? []);
          setError(null);
        }
      } catch {
        if (!cancelled) setError("Não foi possível carregar os agendamentos.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [tab, refreshToken]);

  function selectTab(next: StatusFilter) {
    setLoading(true);
    setTab(next);
  }

  async function updateStatus(id: string, status: "CONFIRMED" | "DECLINED") {
    setUpdatingId(id);
    setError(null);
    try {
      const response = await fetch(`/api/admin/appointments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) throw new Error();
      setRefreshToken((t) => t + 1);
    } catch {
      setError("Não foi possível atualizar o agendamento.");
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold text-black dark:text-zinc-50">Agendamentos</h2>

      <div className="flex gap-2">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => selectTab(t.value)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              tab === t.value
                ? "bg-black text-white dark:bg-white dark:text-black"
                : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {loading ? (
        <p className="text-sm text-zinc-500">Carregando...</p>
      ) : appointments.length === 0 ? (
        <p className="text-sm text-zinc-500">Nenhum agendamento nesta categoria.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {appointments.map((appt) => (
            <li
              key={appt.id}
              className="flex flex-col gap-2 rounded-lg border border-zinc-200 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800"
            >
              <div>
                <p className="font-medium text-black dark:text-zinc-50">
                  {appt.clientName} · {appt.clientPhone}
                </p>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  {appt.service.name} com {appt.barber.name} — {formatDate(appt.date)} às{" "}
                  {minutesToHHMM(appt.startMinutes)}
                </p>
              </div>

              {tab === "PENDING" && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => updateStatus(appt.id, "CONFIRMED")}
                    disabled={updatingId === appt.id}
                    className="rounded bg-green-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    onClick={() => updateStatus(appt.id, "DECLINED")}
                    disabled={updatingId === appt.id}
                    className="rounded bg-red-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                  >
                    Recusar
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
