import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatPriceCents } from "@/lib/money";
import { minutesToHHMM, weekdayNamePt } from "@/lib/time";

export const metadata: Metadata = {
  title: "Barbearia Alfa 2",
  description: "Barbearia Alfa 2, S/n - Barra Grande",
};

// Services/hours can change via the admin area, so avoid a build-time static
// snapshot of this page.
export const dynamic = "force-dynamic";

const BUSINESS_NAME = "Barbearia Alfa 2";
const BUSINESS_ADDRESS = "Barbearia Alfa 2, S/n - Barra Grande";
const MAP_EMBED_SRC =
  "https://www.google.com/maps?q=-8.984461,-35.196642&output=embed";

type HoursRow = {
  dayOfWeek: number;
  closed: boolean;
  openMinutes: number | null;
  closeMinutes: number | null;
};

function describeHours(hours: HoursRow): string {
  if (hours.closed || hours.openMinutes === null || hours.closeMinutes === null) {
    return "fechado";
  }
  return `${minutesToHHMM(hours.openMinutes)}–${minutesToHHMM(hours.closeMinutes)}`;
}

// Groups consecutive weekdays (in natural 0=domingo..6=sábado order) that share
// the same open/close status into ranges like "segunda a sábado: 09:00–19:00".
function groupHours(allHours: HoursRow[]): { label: string; description: string }[] {
  const groups: { start: HoursRow; end: HoursRow; description: string }[] = [];

  for (const hours of allHours) {
    const description = describeHours(hours);
    const last = groups[groups.length - 1];
    if (last && last.end.dayOfWeek === hours.dayOfWeek - 1 && last.description === description) {
      last.end = hours;
    } else {
      groups.push({ start: hours, end: hours, description });
    }
  }

  return groups.map((group) => {
    const label =
      group.start.dayOfWeek === group.end.dayOfWeek
        ? weekdayNamePt(group.start.dayOfWeek)
        : `${weekdayNamePt(group.start.dayOfWeek)} a ${weekdayNamePt(group.end.dayOfWeek)}`;
    return { label, description: group.description };
  });
}

export default async function Home() {
  const [services, businessHours] = await Promise.all([
    prisma.service.findMany({ orderBy: { name: "asc" } }),
    prisma.businessHours.findMany({ orderBy: { dayOfWeek: "asc" } }),
  ]);

  const hoursGroups = groupHours(businessHours);

  return (
    <div className="flex flex-col flex-1 items-center bg-zinc-50 font-sans dark:bg-black">
      <main className="flex w-full max-w-3xl flex-col gap-10 px-6 py-16">
        <header className="flex flex-col gap-2 text-center sm:text-left">
          <h1 className="text-3xl font-semibold tracking-tight text-black dark:text-zinc-50">
            {BUSINESS_NAME}
          </h1>
          <p className="text-zinc-600 dark:text-zinc-400">{BUSINESS_ADDRESS}</p>
        </header>

        <div>
          <Link
            href="/agendar"
            className="inline-flex h-12 items-center justify-center rounded-full bg-black px-8 text-base font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
          >
            Agendar horário
          </Link>
        </div>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold text-black dark:text-zinc-50">
            Horário de funcionamento
          </h2>
          <ul className="flex flex-col gap-1 text-zinc-700 dark:text-zinc-300">
            {hoursGroups.map((group) => (
              <li key={group.label}>
                <span className="capitalize">{group.label}</span>: {group.description}
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold text-black dark:text-zinc-50">Serviços</h2>
          <ul className="flex flex-col gap-2">
            {services.map((service) => (
              <li
                key={service.id}
                className="flex items-center justify-between border-b border-zinc-200 py-2 dark:border-zinc-800"
              >
                <span className="text-zinc-800 dark:text-zinc-200">{service.name}</span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                  {formatPriceCents(service.priceCents)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold text-black dark:text-zinc-50">Localização</h2>
          <div className="overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
            <iframe
              src={MAP_EMBED_SRC}
              width="100%"
              height="300"
              style={{ border: 0 }}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              title={`Mapa: ${BUSINESS_NAME}`}
            />
          </div>
        </section>
      </main>
    </div>
  );
}
