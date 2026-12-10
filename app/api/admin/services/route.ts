import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/** Lists every service. */
export async function GET() {
  const services = await prisma.service.findMany({ orderBy: { name: "asc" } });
  return NextResponse.json({ services });
}

type ServiceInput = {
  id: string;
  name: string;
  priceCents: number | null;
  durationMinutes: number;
};

function isValidRow(row: unknown): row is ServiceInput {
  if (typeof row !== "object" || row === null) return false;
  const { id, name, priceCents, durationMinutes } = row as Record<string, unknown>;

  if (typeof id !== "string" || id === "") return false;
  if (typeof name !== "string" || name.trim() === "") return false;
  if (priceCents !== null && (typeof priceCents !== "number" || !Number.isInteger(priceCents) || priceCents < 0)) {
    return false;
  }
  if (typeof durationMinutes !== "number" || !Number.isInteger(durationMinutes) || durationMinutes <= 0) {
    return false;
  }
  return true;
}

/** Updates `name`/`priceCents`/`durationMinutes` for each given service id.
 * `priceCents: null` means "a combinar" (no fixed price) — `lib/money.ts`'s
 * `formatPriceCents` already renders that, no further wiring needed. */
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

  const rows = rawBody as ServiceInput[];

  try {
    await prisma.$transaction(
      rows.map((row) =>
        prisma.service.update({
          where: { id: row.id },
          data: {
            name: row.name.trim(),
            priceCents: row.priceCents,
            durationMinutes: row.durationMinutes,
          },
        }),
      ),
    );
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
      return NextResponse.json({ error: "Serviço não encontrado." }, { status: 400 });
    }
    throw err;
  }

  return NextResponse.json({ ok: true });
}
