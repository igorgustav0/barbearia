import { NextRequest, NextResponse } from "next/server";
import type { AppointmentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const VALID_STATUSES = ["CONFIRMED", "DECLINED"] as const;
type Status = (typeof VALID_STATUSES)[number];

function isValidStatus(value: unknown): value is Status {
  return typeof value === "string" && (VALID_STATUSES as readonly string[]).includes(value);
}

/**
 * The only allowed transitions, keyed by target status -> statuses it may be
 * reached FROM:
 *   PENDING   -> CONFIRMED
 *   PENDING   -> DECLINED
 *   CONFIRMED -> DECLINED   (barber cancels a confirmed appointment)
 * DECLINED is terminal: a declined appointment can never come back, because
 * its slot may already have been re-booked by someone else.
 */
const ALLOWED_FROM: Record<Status, AppointmentStatus[]> = {
  CONFIRMED: ["PENDING"],
  DECLINED: ["PENDING", "CONFIRMED"],
};

const STALE_MESSAGE =
  "Este agendamento já foi atualizado por outra ação. Recarregue a página para ver o estado atual.";

/**
 * Confirms, declines or cancels an appointment. Declining intentionally does
 * nothing beyond flipping `status` — `lib/booking.ts`'s `getBusyIntervals`
 * already excludes DECLINED appointments, so the slot frees itself the next
 * time `/api/available-slots` is read.
 *
 * The transition check is done atomically by the `updateMany` WHERE clause
 * (no separate read-then-write), so two admins acting on the same
 * appointment from stale tabs can never both "win": the loser's update
 * matches zero rows and gets a 409.
 *
 * Body: `{ status, from? }`. `from` is the status the admin's screen was
 * showing for this row (the dashboard always sends it). When given, the
 * update only applies if the row is STILL in exactly that status — so e.g. a
 * stale "Recusar" click on a pending row that another admin has meanwhile
 * confirmed gets a 409 instead of silently cancelling a confirmed
 * appointment. Without `from`, any allowed source status is accepted.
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

  const { status, from } = rawBody as Record<string, unknown>;
  if (!isValidStatus(status)) {
    return NextResponse.json({ error: "Status inválido." }, { status: 400 });
  }

  let fromStatuses = ALLOWED_FROM[status];
  if (from !== undefined) {
    if (typeof from !== "string" || !(fromStatuses as string[]).includes(from)) {
      return NextResponse.json({ error: "Transição de status inválida." }, { status: 400 });
    }
    fromStatuses = [from as AppointmentStatus];
  }

  const result = await prisma.appointment.updateMany({
    where: { id, status: { in: fromStatuses } },
    data: { status },
  });

  if (result.count === 0) {
    // Either the id doesn't exist or its current status doesn't allow this
    // move. Both are reported as 409: from the admin's point of view the row
    // they were looking at is no longer in the state their screen showed.
    return NextResponse.json({ error: STALE_MESSAGE }, { status: 409 });
  }

  return NextResponse.json({ id, status });
}
