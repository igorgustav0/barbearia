import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import HoursPanel from "./HoursPanel";
import BarbersPanel from "./BarbersPanel";
import ServicesPanel from "./ServicesPanel";

export const metadata: Metadata = {
  title: "Configurações — Barbearia Alfa 2",
};

// Hours/barbers/services change through this very page, so avoid a
// build-time static snapshot (same reasoning as the other admin/public
// pages).
export const dynamic = "force-dynamic";

export default async function ConfiguracoesPage() {
  const [businessHours, barbers, services] = await Promise.all([
    prisma.businessHours.findMany({ orderBy: { dayOfWeek: "asc" } }),
    prisma.barber.findMany({ orderBy: { name: "asc" } }),
    prisma.service.findMany({ orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="flex flex-col flex-1 items-center bg-zinc-50 font-sans dark:bg-black">
      <main className="flex w-full max-w-3xl flex-col gap-10 px-6 py-16">
        <header className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight text-black dark:text-zinc-50">
              Configurações
            </h1>
            <p className="text-zinc-600 dark:text-zinc-400">Barbearia Alfa 2</p>
          </div>
          <Link
            href="/admin"
            className="pt-1 text-sm font-medium text-zinc-600 hover:underline dark:text-zinc-400"
          >
            Voltar ao painel
          </Link>
        </header>

        <HoursPanel
          initialHours={businessHours.map((h) => ({
            dayOfWeek: h.dayOfWeek,
            closed: h.closed,
            openMinutes: h.openMinutes,
            closeMinutes: h.closeMinutes,
          }))}
        />

        <BarbersPanel
          initialBarbers={barbers.map((b) => ({ id: b.id, name: b.name, active: b.active }))}
        />

        <ServicesPanel
          initialServices={services.map((s) => ({
            id: s.id,
            name: s.name,
            priceCents: s.priceCents,
            durationMinutes: s.durationMinutes,
          }))}
        />
      </main>
    </div>
  );
}
