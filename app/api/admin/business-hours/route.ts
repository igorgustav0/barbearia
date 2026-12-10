import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type HoursInput = {
  dayOfWeek: number;
  closed: boolean;
  openMinutes: number | null;
  closeMinutes: number | null;
};

function isValidRow(row: unknown): row is HoursInput {
  if (typeof row !== "object" || row === null) return false;
  const { dayOfWeek, closed, openMinutes, closeMinutes } = row as Record<string, unknown>;

  if (typeof dayOfWeek !== "number" || !Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
    return false;
  }
  if (typeof closed !== "boolean") return false;
  if (openMinutes !== null && (typeof openMinutes !== "number" || !Number.isInteger(openMinutes))) {
    return false;
  }
  if (closeMinutes !== null && (typeof closeMinutes !== "number" || !Number.isInteger(closeMinutes))) {
    return false;
  }
  // An open day must carry real open/close minutes, with close strictly
  // after open. A closed day is allowed to carry stale open/close values
  // (we just ignore them) or nulls — either way it's valid.
  if (!closed && (openMinutes === null || closeMinutes === null || closeMinutes <= openMinutes)) {
    return false;
  }
  return true;
}

/**
 * Replaces the full BusinessHours table (one row per weekday, 0=domingo..
 * 6=sábado) by upserting each row by its `dayOfWeek` primary key. Every
 * public-facing read of hours (`/`, `/agendar`, `/api/available-slots` via
 * `lib/booking.ts`) reads straight from this table, so this is the only
 * write path needed to make a change take effect everywhere.
 */
export async function PUT(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  if (!Array.isArray(rawBody) || rawBody.length === 0 || !rawBody.every(isValidRow)) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }

  const rows = rawBody as HoursInput[];

  await prisma.$transaction(
    rows.map((row) =>
      prisma.businessHours.upsert({
        where: { dayOfWeek: row.dayOfWeek },
        create: row,
        update: {
          closed: row.closed,
          openMinutes: row.openMinutes,
          closeMinutes: row.closeMinutes,
        },
      }),
    ),
  );

  return NextResponse.json({ ok: true });
}
