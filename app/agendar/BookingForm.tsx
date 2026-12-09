"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { formatPriceCents } from "@/lib/money";
import { minutesToHHMM, weekdayNamePt } from "@/lib/time";

type Service = {
  id: string;
  name: string;
  priceCents: number | null;
  durationMinutes: number;
};

type Barber = {
  id: string;
  name: string;
};

type HoursRow = {
  dayOfWeek: number;
  closed: boolean;
  openMinutes: number | null;
  closeMinutes: number | null;
};

const ANY_BARBER_ID = "ANY";
const DAYS_AHEAD = 14;

type WizardStep = "service" | "barber" | "datetime" | "details";
type Step = WizardStep | "success";

function buttonClasses(selected: boolean) {
  return [
    "w-full rounded-lg border px-4 py-3 text-left transition-colors",
    selected
      ? "border-black bg-black text-white dark:border-white dark:bg-white dark:text-black"
      : "border-zinc-200 hover:border-zinc-400 dark:border-zinc-800 dark:hover:border-zinc-600",
  ].join(" ");
}

export default function BookingForm({
  services,
  barbers,
}: {
  services: Service[];
  barbers: Barber[];
}) {
  const [step, setStep] = useState<Step>("service");

  const [serviceId, setServiceId] = useState<string | null>(null);
  const [barberId, setBarberId] = useState<string | null>(null);
  const [dateStr, setDateStr] = useState<string | null>(null);
  const [startMinutes, setStartMinutes] = useState<number | null>(null);

  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");

  const [hours, setHours] = useState<HoursRow[] | null>(null);
  const [slots, setSlots] = useState<number[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/business-hours")
      .then((res) => res.json())
      .then((data: HoursRow[]) => {
        if (!cancelled) setHours(data);
      })
      .catch(() => {
        if (!cancelled) setHours([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const availableDates = useMemo(() => {
    if (!hours) return [];
    const closedDays = new Set(hours.filter((h) => h.closed).map((h) => h.dayOfWeek));
    const today = new Date();
    const result: { dateStr: string; label: string }[] = [];
    for (let i = 0; i < DAYS_AHEAD; i++) {
      const d = new Date(
        Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + i),
      );
      if (closedDays.has(d.getUTCDay())) continue;
      const iso = d.toISOString().slice(0, 10);
      const dayLabel = weekdayNamePt(d.getUTCDay());
      const dateLabel = `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      result.push({ dateStr: iso, label: `${dayLabel} ${dateLabel}` });
    }
    return result;
  }, [hours]);

  async function loadSlots(forDate: string, forService: string, forBarber: string) {
    setSlotsLoading(true);
    setStartMinutes(null);
    try {
      const params = new URLSearchParams({
        date: forDate,
        serviceId: forService,
        barberId: forBarber,
      });
      const res = await fetch(`/api/available-slots?${params.toString()}`);
      const data = await res.json();
      setSlots(Array.isArray(data.slots) ? data.slots : []);
    } catch {
      setSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  }

  function selectService(id: string) {
    setServiceId(id);
    setStep("barber");
  }

  function selectBarber(id: string) {
    setBarberId(id);
    setStep("datetime");
  }

  function selectDate(d: string) {
    setDateStr(d);
    if (serviceId && barberId) {
      void loadSlots(d, serviceId, barberId);
    }
  }

  function selectSlot(minutes: number) {
    setStartMinutes(minutes);
    setErrorMessage(null);
    setStep("details");
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!serviceId || !barberId || !dateStr || startMinutes === null) return;

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId,
          barberId,
          date: dateStr,
          startMinutes,
          clientName,
          clientPhone,
        }),
      });

      if (res.status === 201) {
        setStep("success");
        return;
      }

      const data: { error?: string } = await res.json().catch(() => ({}));

      if (res.status === 409) {
        setErrorMessage(data.error ?? "Esse horário acabou de ser preenchido, escolha outro.");
        setStep("datetime");
        await loadSlots(dateStr, serviceId, barberId);
        return;
      }

      setErrorMessage(data.error ?? "Não foi possível concluir o agendamento. Tente novamente.");
    } catch {
      setErrorMessage("Não foi possível concluir o agendamento. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  const selectedService = services.find((s) => s.id === serviceId) ?? null;
  const selectedBarberName =
    barberId === ANY_BARBER_ID
      ? "Tanto faz"
      : barbers.find((b) => b.id === barberId)?.name ?? null;

  if (step === "success") {
    return (
      <div className="flex flex-col items-center gap-4 rounded-lg border border-zinc-200 p-8 text-center dark:border-zinc-800">
        <h2 className="text-xl font-semibold text-black dark:text-zinc-50">
          Agendamento enviado!
        </h2>
        <p className="text-zinc-600 dark:text-zinc-400">
          Aguardando confirmação do barbeiro.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex flex-wrap gap-2 text-sm text-zinc-500 dark:text-zinc-400">
        {(["service", "barber", "datetime", "details"] as WizardStep[]).map((s, i) => (
          <li
            key={s}
            className={step === s ? "font-semibold text-black dark:text-zinc-50" : undefined}
          >
            {i + 1}. {{ service: "Serviço", barber: "Barbeiro", datetime: "Data/horário", details: "Seus dados" }[s]}
          </li>
        ))}
      </ol>

      {step === "service" && (
        <div className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-black dark:text-zinc-50">
            Escolha o serviço
          </h2>
          <div className="flex flex-col gap-2">
            {services.map((service) => (
              <button
                key={service.id}
                type="button"
                className={buttonClasses(serviceId === service.id)}
                onClick={() => selectService(service.id)}
              >
                <span className="flex items-center justify-between">
                  <span>{service.name}</span>
                  <span className="font-medium">{formatPriceCents(service.priceCents)}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {step === "barber" && (
        <div className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-black dark:text-zinc-50">
            Escolha o barbeiro
          </h2>
          <div className="flex flex-col gap-2">
            {barbers.map((barber) => (
              <button
                key={barber.id}
                type="button"
                className={buttonClasses(barberId === barber.id)}
                onClick={() => selectBarber(barber.id)}
              >
                {barber.name}
              </button>
            ))}
            <button
              type="button"
              className={buttonClasses(barberId === ANY_BARBER_ID)}
              onClick={() => selectBarber(ANY_BARBER_ID)}
            >
              Tanto faz
            </button>
          </div>
          <button
            type="button"
            className="self-start text-sm text-zinc-500 underline dark:text-zinc-400"
            onClick={() => setStep("service")}
          >
            Voltar
          </button>
        </div>
      )}

      {step === "datetime" && (
        <div className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold text-black dark:text-zinc-50">
            Escolha a data e o horário
          </h2>

          {errorMessage && (
            <p className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
              {errorMessage}
            </p>
          )}

          {hours === null ? (
            <p className="text-zinc-500 dark:text-zinc-400">Carregando dias disponíveis...</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {availableDates.map((d) => (
                <button
                  key={d.dateStr}
                  type="button"
                  className={buttonClasses(dateStr === d.dateStr) + " w-auto capitalize"}
                  onClick={() => selectDate(d.dateStr)}
                >
                  {d.label}
                </button>
              ))}
            </div>
          )}

          {dateStr && (
            <div className="flex flex-col gap-2">
              {slotsLoading ? (
                <p className="text-zinc-500 dark:text-zinc-400">Carregando horários...</p>
              ) : slots.length === 0 ? (
                <p className="text-zinc-500 dark:text-zinc-400">
                  Nenhum horário disponível nesse dia.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {slots.map((minutes) => (
                    <button
                      key={minutes}
                      type="button"
                      className={buttonClasses(startMinutes === minutes) + " w-auto"}
                      onClick={() => selectSlot(minutes)}
                    >
                      {minutesToHHMM(minutes)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            className="self-start text-sm text-zinc-500 underline dark:text-zinc-400"
            onClick={() => setStep("barber")}
          >
            Voltar
          </button>
        </div>
      )}

      {step === "details" && (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold text-black dark:text-zinc-50">Seus dados</h2>

          <div className="rounded border border-zinc-200 p-3 text-sm text-zinc-700 dark:border-zinc-800 dark:text-zinc-300">
            <p>{selectedService?.name}</p>
            <p>{selectedBarberName}</p>
            <p>
              {dateStr} às {startMinutes !== null ? minutesToHHMM(startMinutes) : ""}
            </p>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="clientName" className="text-sm font-medium">
              Nome
            </label>
            <input
              id="clientName"
              type="text"
              required
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className="rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="clientPhone" className="text-sm font-medium">
              Telefone
            </label>
            <input
              id="clientPhone"
              type="tel"
              required
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              className="rounded border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </div>

          {errorMessage && (
            <p className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
              {errorMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="rounded-full bg-black px-6 py-3 font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
          >
            {submitting ? "Enviando..." : "Confirmar agendamento"}
          </button>

          <button
            type="button"
            className="self-start text-sm text-zinc-500 underline dark:text-zinc-400"
            onClick={() => setStep("datetime")}
          >
            Voltar
          </button>
        </form>
      )}
    </div>
  );
}
