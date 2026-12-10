import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const VALID_STATUSES = ["CONFIRMED", "DECLINED"] as const;
type Status = (typeof VALID_STATUSES)[number];

function isValidStatus(value: unknown): value is Status {
  return typeof value === "string" && (VALID_STATUSES as readonly string[]).includes(value);
}

/**
 * Confirms or declines a pending appointment. Declining intentionally does
 * nothing beyond flipping `status` — `lib/booking.ts`'s `getBusyIntervals`
 * already excludes DECLINED appointments, so the slot frees itself the next
 * time `/api/available-slots` is read; there is no separate "free the slot"
 * step to perform here.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  if (typeof rawBody !== "object" || rawBody === null) {
    return NextResponse.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  const { status } = rawBody as Record<string, unknown>;
  if (!isValidStatus(status)) {
    return NextResponse.json({ error: "Status inválido." }, { status: 400 });
  }

  try {
    const appointment = await prisma.appointment.update({
      where: { id },
      data: { status },
    });
    return NextResponse.json({ id: appointment.id, status: appointment.status });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
      return NextResponse.json({ error: "Agendamento não encontrado." }, { status: 404 });
    }
    throw err;
  }
}
