import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.barber.createMany({
    data: [{ name: "Barbeiro 1" }, { name: "Barbeiro 2" }],
  });

  await prisma.businessHours.createMany({
    data: [
      { dayOfWeek: 0, closed: true },
      { dayOfWeek: 1, closed: false, openMinutes: 540, closeMinutes: 1140 },
      { dayOfWeek: 2, closed: false, openMinutes: 540, closeMinutes: 1140 },
      { dayOfWeek: 3, closed: false, openMinutes: 540, closeMinutes: 1140 },
      { dayOfWeek: 4, closed: false, openMinutes: 540, closeMinutes: 1140 },
      { dayOfWeek: 5, closed: false, openMinutes: 540, closeMinutes: 1140 },
      { dayOfWeek: 6, closed: false, openMinutes: 540, closeMinutes: 1140 },
    ],
  });

  await prisma.service.createMany({
    data: [
      { name: "Corte", priceCents: 3500, durationMinutes: 30 },
      { name: "Barba", priceCents: 3500, durationMinutes: 30 },
      { name: "Pigmentação", priceCents: null, durationMinutes: 30 },
      { name: "Luzes", priceCents: null, durationMinutes: 30 },
      { name: "Reflexo", priceCents: null, durationMinutes: 30 },
      { name: "Nevou", priceCents: null, durationMinutes: 30 },
    ],
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
