import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const businessHours = await prisma.businessHours.findMany({
    orderBy: { dayOfWeek: "asc" },
  });

  return NextResponse.json(
    businessHours.map((hours) => ({
      dayOfWeek: hours.dayOfWeek,
      closed: hours.closed,
      openMinutes: hours.openMinutes,
      closeMinutes: hours.closeMinutes,
    }))
  );
}
