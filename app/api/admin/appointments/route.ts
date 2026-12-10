import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseDateOnly } from "@/lib/booking";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATUS_FILTERS = ["PENDING", "CONFIRMED", "DECLINED", "ALL"] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];

function isStatusFilter(value: string): value is StatusFilter {
  return (STATUS_FILTERS as readonly string[]).includes(value);
}

/**
 * Lists appointments for the admin dashboard, joined with barber/service
 * names so the UI never has to make extra round-trips. Defaults to
 * `status=PENDING` (the dashboard's default view) and accepts `status=ALL`
 * to drop the filter entirely. `date` is optional and exact-matches a single
 * day.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const statusParam = searchParams.get("status") ?? "PENDING";
  const dateParam = searchParams.get("date");

  if (!isStatusFilter(statusParam)) {
    return NextResponse.json({ error: "Status inválido." }, { status: 400 });
  }

  if (dateParam && !DATE_RE.test(dateParam)) {
    return NextResponse.json({ error: "Data inválida." }, { status: 400 });
  }

  const where: Prisma.AppointmentWhereInput = {};
  if (statusParam !== "ALL") {
    where.status = statusParam;
  }
  if (dateParam) {
    where.date = parseDateOnly(dateParam);
  }

  const appointments = await prisma.appointment.findMany({
    where,
    include: { barber: true, service: true },
    orderBy: [{ date: "asc" }, { startMinutes: "asc" }],
  });

  return NextResponse.json({ appointments });
}
