import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import AppointmentsPanel from "./AppointmentsPanel";
import BlockedSlotsPanel from "./BlockedSlotsPanel";
import LogoutButton from "./LogoutButton";

export const metadata: Metadata = {
  title: "Painel administrativo — Barbearia Alfa 2",
};

// Barbers/appointments can change at any time, so avoid a build-time static
// snapshot of this page (same reasoning as the public home/agendar pages).
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const barbers = await prisma.barber.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
  });
  const barberOptions = barbers.map((barber) => ({ id: barber.id, name: barber.name }));

  return (
    <div className="flex flex-col flex-1 items-center bg-zinc-50 font-sans dark:bg-black">
      <main className="flex w-full max-w-3xl flex-col gap-10 px-6 py-16">
        <header className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight text-black dark:text-zinc-50">
              Painel administrativo
            </h1>
            <p className="text-zinc-600 dark:text-zinc-400">Barbearia Alfa 2</p>
          </div>
          <div className="flex items-center gap-4 pt-1">
            <Link
              href="/admin/configuracoes"
              className="text-sm font-medium text-zinc-600 hover:underline dark:text-zinc-400"
            >
              Configurações
            </Link>
            <LogoutButton />
          </div>
        </header>

        <AppointmentsPanel barbers={barberOptions} />

        <BlockedSlotsPanel barbers={barberOptions} />
      </main>
    </div>
  );
}
