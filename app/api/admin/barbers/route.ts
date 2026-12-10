import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/** Lists every barber (active and inactive) so the admin can manage both. */
export async function GET() {
  const barbers = await prisma.barber.findMany({ orderBy: { name: "asc" } });
  return NextResponse.json({ barbers });
}

type BarberInput = { id: string; name: string; active: boolean };

function isValidRow(row: unknown): row is BarberInput {
  if (typeof row !== "object" || row === null) return false;
  const { id, name, active } = row as Record<string, unknown>;
  return (
    typeof id === "string" &&
    id !== "" &&
    typeof name === "string" &&
    name.trim() !== "" &&
    typeof active === "boolean"
  );
}

/** Updates `name`/`active` for each given barber id (e.g. renaming a barber
 * or deactivating one who left). Does not create or delete barbers. */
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

  const rows = rawBody as BarberInput[];

  try {
    await prisma.$transaction(
      rows.map((row) =>
        prisma.barber.update({
          where: { id: row.id },
          data: { name: row.name.trim(), active: row.active },
        }),
      ),
    );
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
      return NextResponse.json({ error: "Barbeiro não encontrado." }, { status: 400 });
    }
    throw err;
  }

  return NextResponse.json({ ok: true });
}
