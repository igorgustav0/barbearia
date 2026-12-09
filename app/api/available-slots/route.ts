import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  computeFreeSlotsForBarber,
  filterOutPastSlots,
  isPastDateStr,
  parseDateOnly,
} from "@/lib/booking";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const dateStr = searchParams.get("date");
  const serviceId = searchParams.get("serviceId");
  const barberId = searchParams.get("barberId");

  if (!dateStr || !DATE_RE.test(dateStr) || !serviceId || !barberId) {
    return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
  }

  if (isPastDateStr(dateStr)) {
    return NextResponse.json({ slots: [] });
  }

  const service = await prisma.service.findUnique({ where: { id: serviceId } });
  if (!service) {
    return NextResponse.json({ error: "Serviço inválido." }, { status: 400 });
  }

  const dateObj = parseDateOnly(dateStr);
  const dayOfWeek = dateObj.getUTCDay();

  const businessHours = await prisma.businessHours.findUnique({ where: { dayOfWeek } });
  const openMinutes = businessHours?.openMinutes ?? null;
  const closeMinutes = businessHours?.closeMinutes ?? null;
  if (!businessHours || businessHours.closed || openMinutes === null || closeMinutes === null) {
    return NextResponse.json({ slots: [] });
  }

  const barbers = await prisma.barber.findMany({
    where: barberId === "ANY" ? { active: true } : { id: barberId, active: true },
  });

  const slotSets = await Promise.all(
    barbers.map((barber) =>
      computeFreeSlotsForBarber(prisma, {
        barberId: barber.id,
        dateObj,
        openMinutes,
        closeMinutes,
        serviceDurationMinutes: service.durationMinutes,
      }),
    ),
  );

  const union = Array.from(new Set(slotSets.flat())).sort((a, b) => a - b);
  const futureOnly = filterOutPastSlots(dateStr, union);

  return NextResponse.json({ slots: futureOnly });
}
