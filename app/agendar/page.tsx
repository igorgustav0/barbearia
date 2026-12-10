import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import BookingForm from "./BookingForm";

export const metadata: Metadata = {
  title: "Agendar horário — Barbearia Alfa 2",
};

// Services/barbers can change via the admin area, so avoid a build-time
// static snapshot of this page (same reasoning as the home page).
export const dynamic = "force-dynamic";

export default async function AgendarPage() {
  const [services, barbers] = await Promise.all([
    prisma.service.findMany({ orderBy: { name: "asc" } }),
    prisma.barber.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="flex flex-col flex-1 items-center bg-zinc-50 font-sans dark:bg-black">
      <main className="flex w-full max-w-3xl flex-col gap-8 px-6 py-16">
        <header className="flex flex-col gap-2 text-center sm:text-left">
          <h1 className="text-3xl font-semibold tracking-tight text-black dark:text-zinc-50">
            Agendar horário
          </h1>
          <p className="text-zinc-600 dark:text-zinc-400">Barbearia Alfa 2</p>
        </header>

        <BookingForm
          services={services.map((s) => ({
            id: s.id,
            name: s.name,
            priceCents: s.priceCents,
            durationMinutes: s.durationMinutes,
          }))}
          barbers={barbers.map((b) => ({ id: b.id, name: b.name }))}
        />
      </main>
    </div>
  );
}
