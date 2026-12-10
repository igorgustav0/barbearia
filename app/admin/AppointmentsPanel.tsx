"use client";

import { useEffect, useState } from "react";
import { minutesToHHMM } from "@/lib/time";
import { todayDateStr } from "@/lib/booking";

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

type BarberOption = { id: string; name: string };

const ALL_BARBERS = "ALL";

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

/**
 * Query string for the current tab. Pending always lists every pending
 * appointment (nothing there may be hidden). Confirmed/Declined only list
 * appointments from shop-local today onward — otherwise they'd grow into an
 * unbounded history — optionally narrowed to one barber's agenda.
 */
function buildQuery(tab: StatusFilter, barberFilter: string): string {
  const params = new URLSearchParams({ status: tab });
  if (tab !== "PENDING") {
    params.set("fromDate", todayDateStr());
    if (barberFilter !== ALL_BARBERS) params.set("barberId", barberFilter);
  }
  return params.toString();
}

export default function AppointmentsPanel({ barbers }: { barbers: BarberOption[] }) {
  const [tab, setTab] = useState<StatusFilter>("PENDING");
  const [barberFilter, setBarberFilter] = useState<string>(ALL_BARBERS);
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  // Failure to load the list (cleared by the next successful load).
  const [loadError, setLoadError] = useState<string | null>(null);
  // Failure of a confirm/decline/cancel action. Kept separate from
  // `loadError` so the list refresh that follows a 409 doesn't wipe the
  // "already updated by another action" message before the admin sees it.
  const [actionError, setActionError] = useState<string | null>(null);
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
        const response = await fetch(`/api/admin/appointments?${buildQuery(tab, barberFilter)}`);
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!cancelled) {
          setAppointments(data.appointments ?? []);
          setLoadError(null);
        }
      } catch {
        if (!cancelled) setLoadError("Não foi possível carregar os agendamentos.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [tab, barberFilter, refreshToken]);

  function selectTab(next: StatusFilter) {
    setLoading(true);
    setActionError(null);
    setTab(next);
  }

  function selectBarber(next: string) {
    setLoading(true);
    setActionError(null);
    setBarberFilter(next);
  }

  /**
   * `from` is the status this row is currently displayed with. The server
   * only applies the change if the row is still in that status, so acting on
   * a stale screen (another admin already confirmed/declined it) returns a
   * 409 instead of silently overwriting the other action.
   */
  async function updateStatus(
    id: string,
    status: "CONFIRMED" | "DECLINED",
    from: "PENDING" | "CONFIRMED",
  ) {
    setUpdatingId(id);
    setActionError(null);
    try {
      const response = await fetch(`/api/admin/appointments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, from }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setActionError(data?.error ?? "Não foi possível atualizar o agendamento.");
        // Re-read the list anyway, so a stale row (409) is replaced by its
        // real current state.
        setRefreshToken((t) => t + 1);
        return;
      }
      setRefreshToken((t) => t + 1);
    } catch {
      setActionError("Não foi possível atualizar o agendamento.");
    } finally {
      setUpdatingId(null);
    }
  }

  function cancelConfirmed(appt: AppointmentRow) {
    const ok = window.confirm(
      `Cancelar o agendamento de ${appt.clientName} em ${formatDate(appt.date)} às ${minutesToHHMM(
        appt.startMinutes,
      )}? O horário volta a ficar livre para outros clientes.`,
    );
    if (!ok) return;
    void updateStatus(appt.id, "DECLINED", "CONFIRMED");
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

      {tab !== "PENDING" && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label htmlFor="barber-filter" className="text-zinc-600 dark:text-zinc-400">
            Barbeiro:
          </label>
          <select
            id="barber-filter"
            value={barberFilter}
            onChange={(event) => selectBarber(event.target.value)}
            className="rounded border border-zinc-300 px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900"
          >
            <option value={ALL_BARBERS}>Todos</option>
            {barbers.map((barber) => (
              <option key={barber.id} value={barber.id}>
                {barber.name}
              </option>
            ))}
          </select>
          <span className="text-zinc-500">Mostrando de hoje em diante.</span>
        </div>
      )}

      {loadError && <p className="text-sm text-red-600">{loadError}</p>}
      {actionError && <p className="text-sm text-red-600">{actionError}</p>}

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
                    onClick={() => updateStatus(appt.id, "CONFIRMED", "PENDING")}
                    disabled={updatingId === appt.id}
                    className="rounded bg-green-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    onClick={() => updateStatus(appt.id, "DECLINED", "PENDING")}
                    disabled={updatingId === appt.id}
                    className="rounded bg-red-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                  >
                    Recusar
                  </button>
                </div>
              )}

              {tab === "CONFIRMED" && (
                <button
                  type="button"
                  onClick={() => cancelConfirmed(appt)}
                  disabled={updatingId === appt.id}
                  className="self-start rounded border border-red-600 px-3 py-1.5 text-sm font-medium text-red-600 disabled:opacity-50 sm:self-auto dark:border-red-500 dark:text-red-500"
                >
                  Cancelar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
