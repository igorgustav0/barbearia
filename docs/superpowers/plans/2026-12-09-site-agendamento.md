# Site de Agendamento da Barbearia Alfa 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the v1 booking site for Barbearia Alfa 2 — public site with
services/hours/map, online booking with real availability, and a
password-protected admin panel to confirm/decline bookings and manage
hours, barbers and services.

**Architecture:** Next.js (App Router, TypeScript) monolith: server
components/pages for the public site and admin UI, API routes for data
access, Prisma + PostgreSQL (Supabase) for storage, deployed serverless on
Vercel. Scheduling logic (availability, "tanto faz" assignment) is written
as pure, DB-free functions in `lib/` so it can be unit-tested directly;
API routes are thin wrappers that fetch data and call those functions.
Admin auth is a single shared password (bcrypt hash in an env var) and a
signed, stateless session cookie (no user table). Given the project's
small scope, DB-backed routes are verified manually against a running dev
server rather than with integration tests against a live database;
automated tests are reserved for the pure logic in `lib/`.

**Tech Stack:** Next.js 15 (App Router) + TypeScript, Tailwind CSS,
Prisma ORM, PostgreSQL (Supabase free tier), bcryptjs + jsonwebtoken for
admin auth, Vitest for unit tests, deployed on Vercel.

**Spec:** `docs/superpowers/specs/2026-12-09-site-agendamento-design.md`

## Global Constraints

- Horário padrão: segunda a sábado 9h–19h, domingo fechado — editável no
  admin.
- Corte R$35, Barba R$35; duração padrão de 30 min para todos os
  serviços — editável no admin.
- Pigmentação, Luzes, Reflexo e Nevou entram sem preço fixo ("a
  combinar") e já ficam disponíveis para agendamento.
- Sem notificação automática por WhatsApp nesta fase (Fase 2 futura,
  fora deste plano).
- Login do admin: uma única senha compartilhada entre os 2 barbeiros.
- Custo recorrente zero ou baixo: hospedagem serverless (Vercel) +
  Supabase, ambos na camada gratuita.
- Quando o cliente escolhe "tanto faz", o sistema atribui automaticamente
  ao barbeiro com menos agendamentos naquele dia (não é escolha manual do
  cliente).

## Review Focus

- Duas pessoas tentando marcar o mesmo horário/barbeiro ao mesmo tempo —
  a segunda tentativa deve ser recusada com uma mensagem clara, não criar
  um conflito. (Task 7)
- Chamada direta à API de agendamento pedindo um horário fora do
  funcionamento ou no passado (contornando a UI) deve ser rejeitada no
  servidor, não só escondida na tela. (Task 7)
- Um agendamento recusado deve liberar o horário para novas marcações; só
  PENDENTE e CONFIRMADO ocupam a agenda. (Task 3, Task 7)
- Marcar um barbeiro como "off" num dia que já tem agendamento confirmado
  não deve apagar ou alterar esse agendamento — só impede novas marcações
  naquele dia. (Task 9)
- Telefone do cliente vazio ou claramente inválido no formulário de
  agendamento deve ser rejeitado no servidor (não só no campo do
  formulário). (Task 7)

---

## Task 1: Project scaffold + database schema + seed data

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.js`,
  `tailwind.config.ts`, `postcss.config.js`, `app/layout.tsx`,
  `app/globals.css`
- Create: `prisma/schema.prisma`
- Create: `prisma/seed.ts`
- Create: `lib/prisma.ts`
- Create: `.env.example`
- Test: `scripts/verify-seed.ts` (throwaway verification script, not a
  permanent test)

**Interfaces:**
- Produces: Prisma models `Barber`, `Service`, `Appointment`,
  `BusinessHours`, `BarberDayOff`, `BlockedSlot`, enum
  `AppointmentStatus` (`PENDING`, `CONFIRMED`, `DECLINED`); a singleton
  Prisma client exported as `prisma` from `lib/prisma.ts`.

- [ ] **Step 1: Scaffold the Next.js project**

Run `npx create-next-app@latest . --typescript --tailwind --app --eslint --no-src-dir --import-alias "@/*"` in `C:\Users\Igor\Documents\barbearia` (answer prompts to not overwrite `docs/` or `.git`).

- [ ] **Step 2: Add Prisma, bcryptjs, jsonwebtoken, vitest as dependencies**

Run: `npm install prisma @prisma/client bcryptjs jsonwebtoken && npm install -D vitest @types/bcryptjs @types/jsonwebtoken`

- [ ] **Step 3: Write `prisma/schema.prisma`**

Models and fields, exactly:

```prisma
model Barber {
  id        String         @id @default(cuid())
  name      String
  active    Boolean        @default(true)
  appointments Appointment[]
  daysOff   BarberDayOff[]
  blockedSlots BlockedSlot[]
}

model Service {
  id              String        @id @default(cuid())
  name            String
  priceCents      Int?
  durationMinutes Int           @default(30)
  appointments    Appointment[]
}

enum AppointmentStatus {
  PENDING
  CONFIRMED
  DECLINED
}

model Appointment {
  id           String            @id @default(cuid())
  barberId     String
  barber       Barber            @relation(fields: [barberId], references: [id])
  serviceId    String
  service      Service           @relation(fields: [serviceId], references: [id])
  clientName   String
  clientPhone  String
  date         DateTime
  startMinutes Int
  endMinutes   Int
  status       AppointmentStatus @default(PENDING)
  autoAssigned Boolean           @default(false)
  createdAt    DateTime          @default(now())
}

model BusinessHours {
  dayOfWeek    Int     @id
  closed       Boolean @default(false)
  openMinutes  Int?
  closeMinutes Int?
}

model BarberDayOff {
  id       String   @id @default(cuid())
  barberId String
  barber   Barber   @relation(fields: [barberId], references: [id])
  date     DateTime

  @@unique([barberId, date])
}

model BlockedSlot {
  id           String  @id @default(cuid())
  barberId     String
  barber       Barber  @relation(fields: [barberId], references: [id])
  date         DateTime
  startMinutes Int
  endMinutes   Int
  reason       String?
}
```

`date` fields store a UTC midnight timestamp representing a calendar day
(no time-of-day meaning); `startMinutes`/`endMinutes` hold the real time
as minutes since midnight in the shop's local time.

- [ ] **Step 4: Set `DATABASE_URL` and run the first migration**

Add `DATABASE_URL` to `.env` (Supabase connection string) and
`.env.example` with a placeholder. Run:
`npx prisma migrate dev --name init`
Expected: migration applies with no errors, `prisma/migrations/` created.

- [ ] **Step 5: Write `lib/prisma.ts`**

Export a singleton `PrismaClient` instance named `prisma`, guarded
against creating multiple instances on Next.js hot reload (the standard
`globalThis` pattern).

- [ ] **Step 6: Write `prisma/seed.ts`**

Seeds, in order:
- 2 `Barber` rows: `{ name: "Barbeiro 1" }`, `{ name: "Barbeiro 2" }`
- `BusinessHours` rows for `dayOfWeek` 0–6: `0` (domingo) `{ closed: true }`; `1`–`6` `{ closed: false, openMinutes: 540, closeMinutes: 1140 }`
- 6 `Service` rows: `Corte` (`priceCents: 3500, durationMinutes: 30`),
  `Barba` (`priceCents: 3500, durationMinutes: 30`), `Pigmentação`,
  `Luzes`, `Reflexo`, `Nevou` (each `priceCents: null, durationMinutes: 30`)

Add a `"seed"` entry to `package.json`'s `prisma` config pointing at this
file.

- [ ] **Step 7: Run the seed and verify**

Run: `npx prisma db seed`
Then run a throwaway `scripts/verify-seed.ts` that queries counts
(`prisma.barber.count()`, `prisma.service.count()`,
`prisma.businessHours.count()`) and prints them; run with
`npx tsx scripts/verify-seed.ts`.
Expected output: `barbers=2 services=6 businessHours=7`. Delete the
script after confirming.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat: scaffold Next.js project with Prisma schema and seed data"
```

---

## Task 2: Core time/money helpers

**Files:**
- Create: `lib/time.ts`
- Create: `lib/time.test.ts`
- Create: `lib/money.ts`
- Create: `lib/money.test.ts`

**Interfaces:**
- Produces: `minutesToHHMM(minutes: number): string`,
  `hhmmToMinutes(hhmm: string): number`,
  `weekdayNamePt(dayOfWeek: number): string`,
  `formatPriceCents(cents: number | null): string`

- [ ] **Step 1: Write failing tests for `lib/time.ts`**

```ts
import { describe, it, expect } from "vitest";
import { minutesToHHMM, hhmmToMinutes, weekdayNamePt } from "./time";

describe("minutesToHHMM", () => {
  it("formats 540 as 09:00", () => {
    expect(minutesToHHMM(540)).toBe("09:00");
  });
  it("formats 1140 as 19:00", () => {
    expect(minutesToHHMM(1140)).toBe("19:00");
  });
});

describe("hhmmToMinutes", () => {
  it("parses 09:00 as 540", () => {
    expect(hhmmToMinutes("09:00")).toBe(540);
  });
});

describe("weekdayNamePt", () => {
  it("names 0 as domingo and 6 as sábado", () => {
    expect(weekdayNamePt(0)).toBe("domingo");
    expect(weekdayNamePt(6)).toBe("sábado");
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run lib/time.test.ts`
Expected: FAIL (module `./time` has no exports yet)

- [ ] **Step 3: Implement `lib/time.ts`**

Implement the three functions per the signatures above. `weekdayNamePt`
maps 0–6 to `["domingo","segunda","terça","quarta","quinta","sexta","sábado"]`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run lib/time.test.ts`
Expected: PASS

- [ ] **Step 5: Write failing tests for `lib/money.ts`**

```ts
import { describe, it, expect } from "vitest";
import { formatPriceCents } from "./money";

describe("formatPriceCents", () => {
  it("formats 3500 as R$ 35,00", () => {
    expect(formatPriceCents(3500)).toBe("R$ 35,00");
  });
  it("formats null as A combinar", () => {
    expect(formatPriceCents(null)).toBe("A combinar");
  });
});
```

- [ ] **Step 6: Run test to verify it fails**

Run: `npx vitest run lib/money.test.ts`
Expected: FAIL

- [ ] **Step 7: Implement `lib/money.ts`**

- [ ] **Step 8: Run test to verify it passes**

Run: `npx vitest run lib/money.test.ts`
Expected: PASS

- [ ] **Step 9: Commit**

```bash
git add lib/time.ts lib/time.test.ts lib/money.ts lib/money.test.ts
git commit -m "feat: add time and money formatting helpers"
```

---

## Task 3: Availability engine

**Files:**
- Create: `lib/availability.ts`
- Create: `lib/availability.test.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks (pure, standalone).
- Produces: `BusyInterval { startMinutes: number; endMinutes: number }`,
  `computeAvailableSlots(params: { openMinutes: number; closeMinutes:
  number; serviceDurationMinutes: number; busyIntervals: BusyInterval[];
  isDayOff: boolean; stepMinutes?: number }): number[]` — returns sorted
  start times (minutes since midnight) where a slot of
  `serviceDurationMinutes` fits without overlapping any `busyIntervals`,
  stepping through the day in `stepMinutes` increments (default `15`).
  `PENDING` and `CONFIRMED` appointments (and `BlockedSlot`s) are the
  caller's responsibility to pass in as `busyIntervals`; `DECLINED`
  appointments must NOT be included.

- [ ] **Step 1: Write failing tests**

```ts
import { describe, it, expect } from "vitest";
import { computeAvailableSlots } from "./availability";

const base = { openMinutes: 540, closeMinutes: 1140, serviceDurationMinutes: 30, isDayOff: false };

describe("computeAvailableSlots", () => {
  it("returns the full day in 15-min steps when nothing is busy", () => {
    const slots = computeAvailableSlots({ ...base, busyIntervals: [] });
    expect(slots[0]).toBe(540);
    expect(slots[slots.length - 1]).toBe(1140 - 30); // last slot still fits before close
  });

  it("excludes a slot that overlaps an existing appointment", () => {
    const slots = computeAvailableSlots({ ...base, busyIntervals: [{ startMinutes: 600, endMinutes: 630 }] });
    expect(slots).not.toContain(600);
    expect(slots).not.toContain(615); // would overlap 600-630
    expect(slots).toContain(630);
  });

  it("returns no slots when isDayOff is true", () => {
    const slots = computeAvailableSlots({ ...base, busyIntervals: [], isDayOff: true });
    expect(slots).toEqual([]);
  });

  it("never returns a slot that would run past closing time", () => {
    const slots = computeAvailableSlots({ ...base, busyIntervals: [] });
    expect(slots.every(s => s + base.serviceDurationMinutes <= base.closeMinutes)).toBe(true);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run lib/availability.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `computeAvailableSlots` in `lib/availability.ts`**

Step from `openMinutes` to `closeMinutes` by `stepMinutes`; for each
candidate start, keep it if `isDayOff` is false, the candidate's
`[start, start + serviceDurationMinutes)` fits at or before
`closeMinutes`, and it overlaps none of `busyIntervals`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run lib/availability.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add lib/availability.ts lib/availability.test.ts
git commit -m "feat: add pure availability-slot calculation"
```

---

## Task 4: Barber auto-assignment for "tanto faz"

**Files:**
- Create: `lib/assignBarber.ts`
- Create: `lib/assignBarber.test.ts`

**Interfaces:**
- Produces: `BarberCandidate { barberId: string; appointmentCountOnDate:
  number }`, `pickBarberForTantoFaz(candidates: BarberCandidate[]):
  string | null` — returns the `barberId` with the lowest
  `appointmentCountOnDate`; ties break by first occurrence in the input
  array; returns `null` for an empty array.

- [ ] **Step 1: Write failing tests**

```ts
import { describe, it, expect } from "vitest";
import { pickBarberForTantoFaz } from "./assignBarber";

describe("pickBarberForTantoFaz", () => {
  it("picks the barber with fewer appointments", () => {
    const result = pickBarberForTantoFaz([
      { barberId: "a", appointmentCountOnDate: 3 },
      { barberId: "b", appointmentCountOnDate: 1 },
    ]);
    expect(result).toBe("b");
  });

  it("breaks ties by first occurrence", () => {
    const result = pickBarberForTantoFaz([
      { barberId: "a", appointmentCountOnDate: 2 },
      { barberId: "b", appointmentCountOnDate: 2 },
    ]);
    expect(result).toBe("a");
  });

  it("returns null for an empty list", () => {
    expect(pickBarberForTantoFaz([])).toBeNull();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run lib/assignBarber.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `pickBarberForTantoFaz` in `lib/assignBarber.ts`**

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run lib/assignBarber.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add lib/assignBarber.ts lib/assignBarber.test.ts
git commit -m "feat: add tanto-faz barber auto-assignment"
```

---

## Task 5: Admin auth (login/logout, session middleware)

**Files:**
- Create: `lib/auth.ts`
- Create: `lib/auth.test.ts`
- Create: `app/api/admin/login/route.ts`
- Create: `app/api/admin/logout/route.ts`
- Create: `app/admin/login/page.tsx`
- Create: `middleware.ts`

**Interfaces:**
- Consumes: none from earlier tasks.
- Produces: `hashPassword(password: string): Promise<string>`,
  `verifyPassword(password: string, hash: string): Promise<boolean>`,
  `signSessionToken(secret: string, expiresInSeconds: number): string`,
  `verifySessionToken(token: string, secret: string): boolean`. Env vars
  `ADMIN_PASSWORD_HASH` and `ADMIN_SESSION_SECRET`, cookie name
  `admin_session`. Later admin API routes rely on `middleware.ts`
  already having rejected unauthenticated requests to `/admin/*` and
  `/api/admin/*` (except the login route).

- [ ] **Step 1: Write failing tests for `lib/auth.ts`**

```ts
import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword, signSessionToken, verifySessionToken } from "./auth";

describe("password hashing", () => {
  it("verifies a correct password against its hash", async () => {
    const hash = await hashPassword("senha-teste");
    expect(await verifyPassword("senha-teste", hash)).toBe(true);
  });
  it("rejects a wrong password", async () => {
    const hash = await hashPassword("senha-teste");
    expect(await verifyPassword("errada", hash)).toBe(false);
  });
});

describe("session tokens", () => {
  it("verifies a token signed with the same secret", () => {
    const token = signSessionToken("secret-1", 60);
    expect(verifySessionToken(token, "secret-1")).toBe(true);
  });
  it("rejects a token signed with a different secret", () => {
    const token = signSessionToken("secret-1", 60);
    expect(verifySessionToken(token, "secret-2")).toBe(false);
  });
  it("rejects an expired token", () => {
    const token = signSessionToken("secret-1", -1);
    expect(verifySessionToken(token, "secret-1")).toBe(false);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run lib/auth.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement `lib/auth.ts`**

`hashPassword`/`verifyPassword` use `bcryptjs`. `signSessionToken` uses
`jsonwebtoken.sign({ admin: true }, secret, { expiresIn: expiresInSeconds
})`; `verifySessionToken` uses `jsonwebtoken.verify` in a try/catch,
returning `false` on any failure (bad signature or expiry).

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run lib/auth.test.ts`
Expected: PASS

- [ ] **Step 5: Implement `app/api/admin/login/route.ts`**

`POST` body `{ password: string }`. Compares against
`process.env.ADMIN_PASSWORD_HASH` with `verifyPassword`; on success sets
an httpOnly `admin_session` cookie to `signSessionToken(process.env.ADMIN_SESSION_SECRET!, 60 * 60 * 24 * 30)` and returns `{ ok: true }`;
on failure returns 401 `{ ok: false }`.

- [ ] **Step 6: Implement `app/api/admin/logout/route.ts`**

`POST` clears the `admin_session` cookie, returns `{ ok: true }`.

- [ ] **Step 7: Implement `middleware.ts`**

Match `/admin/:path*` and `/api/admin/:path*`, excluding
`/admin/login` and `/api/admin/login`. Reads the `admin_session` cookie
and calls `verifySessionToken`; redirects to `/admin/login` (for
`/admin/*` page requests) or returns 401 JSON (for `/api/admin/*`
requests) when invalid or missing.

- [ ] **Step 8: Implement `app/admin/login/page.tsx`**

A simple form (password field, submit) that posts to
`/api/admin/login` and redirects to `/admin` on success, showing an
error message on 401.

- [ ] **Step 9: Manually verify the login flow**

Run `npm run dev`, generate a hash for a test password with a one-off
`node -e "console.log(require('bcryptjs').hashSync('test123', 10))"`,
set it as `ADMIN_PASSWORD_HASH` and a random string as
`ADMIN_SESSION_SECRET` in `.env`, restart the dev server. Confirm:
visiting `/admin` redirects to `/admin/login`; submitting the wrong
password shows an error and does not redirect; submitting `test123`
redirects to `/admin` and reloading `/admin` stays logged in.

- [ ] **Step 10: Commit**

```bash
git add lib/auth.ts lib/auth.test.ts app/api/admin/login app/api/admin/logout app/admin/login middleware.ts
git commit -m "feat: add admin password auth and session middleware"
```

---

## Task 6: Public site — home page, services and hours

**Files:**
- Create: `app/api/services/route.ts`
- Create: `app/api/business-hours/route.ts`
- Create: `app/page.tsx`

**Interfaces:**
- Consumes: `prisma` (Task 1), `formatPriceCents`, `weekdayNamePt`,
  `minutesToHHMM` (Task 2).
- Produces: `GET /api/services` → `{ id, name, priceCents,
  durationMinutes }[]`; `GET /api/business-hours` → `{ dayOfWeek,
  closed, openMinutes, closeMinutes }[]`, both ordered ascending by
  their natural key.

- [ ] **Step 1: Implement `GET /api/services`**

Returns all `Service` rows via `prisma.service.findMany({ orderBy: { name: "asc" } })`.

- [ ] **Step 2: Implement `GET /api/business-hours`**

Returns all `BusinessHours` rows via
`prisma.businessHours.findMany({ orderBy: { dayOfWeek: "asc" } })`.

- [ ] **Step 3: Implement `app/page.tsx`**

Server component: fetches barbershop name ("Barbearia Alfa 2"), address
("Barbearia Alfa 2, S/n - Barra Grande"), and an embedded Google Maps
iframe centered on `-8.984461, -35.196642` directly (static content, no
API needed for these); fetches services and business hours from the
two routes above (or queries Prisma directly, since this is a server
component) and renders: hours as "segunda a sábado, 09:00–19:00,
domingo fechado"-style list using `weekdayNamePt`/`minutesToHHMM`;
services list with `formatPriceCents`; a prominent link/button to
`/agendar`.

- [ ] **Step 4: Manually verify**

Run `npm run dev`, open `/`, confirm name/address/map/hours/services
match the seeded data from Task 1.

- [ ] **Step 5: Commit**

```bash
git add app/api/services app/api/business-hours app/page.tsx
git commit -m "feat: add public home page with services and hours"
```

---

## Task 7: Public booking flow

**Files:**
- Create: `app/api/available-slots/route.ts`
- Create: `app/api/appointments/route.ts`
- Create: `app/agendar/page.tsx`

**Interfaces:**
- Consumes: `computeAvailableSlots`, `BusyInterval` (Task 3),
  `pickBarberForTantoFaz`, `BarberCandidate` (Task 4), `prisma` (Task 1).
- Produces: `GET /api/available-slots?date=YYYY-MM-DD&serviceId=...&barberId=...|ANY`
  → `{ slots: number[] }` (per-barber) or
  `{ slots: number[] }` representing the union of slots where at least
  one active barber is free, when `barberId=ANY`; `POST /api/appointments`
  body `{ serviceId, barberId: string | "ANY", date: "YYYY-MM-DD",
  startMinutes: number, clientName: string, clientPhone: string }` →
  `201 { id }` on success, `409 { error }` on conflict, `400 { error }`
  on invalid input (past date/time, outside business hours, empty name
  or phone).

- [ ] **Step 1: Implement `GET /api/available-slots`**

Loads the `Service` (for `durationMinutes`), `BusinessHours` row for the
requested date's weekday, and active `Barber`s (all, or the one
specified). For each candidate barber: checks `BarberDayOff` for that
date (sets `isDayOff`), loads that barber's `PENDING`/`CONFIRMED`
`Appointment`s and `BlockedSlot`s for the date as `BusyInterval[]`, and
calls `computeAvailableSlots`. When `barberId=ANY`, returns the sorted
union of all candidate barbers' free slots (a slot is open if at least
one barber is free then — the actual barber is chosen at booking time).
When the requested date's `BusinessHours.closed` is true, or the date is
in the past, returns `{ slots: [] }`.

- [ ] **Step 2: Implement `POST /api/appointments`**

Validates: `clientName` and `clientPhone` are non-empty after trimming;
`date` + `startMinutes` is not in the past; the weekday's
`BusinessHours` is not closed and the requested
`[startMinutes, startMinutes + service.durationMinutes)` fits within
`openMinutes`/`closeMinutes`. Resolves the barber: if `barberId !==
"ANY"`, uses it directly. If `barberId === "ANY"`, for each active,
non-day-off barber, loads that barber's busy intervals for the date and
calls `computeAvailableSlots` (same as the `available-slots` route) to
find which of those barbers actually have the requested `startMinutes`
free; if none do, respond `409` immediately; otherwise call
`pickBarberForTantoFaz` only over that free subset (with their
appointment counts for the date) and record `autoAssigned: true`.

Then, regardless of how the barber was resolved, run the insert inside
`prisma.$transaction(async (tx) => {...}, { isolationLevel:
Prisma.TransactionIsolationLevel.Serializable })`: inside the callback,
re-fetch that barber's busy intervals for the date, recompute
`computeAvailableSlots`, and throw if the requested `startMinutes` is no
longer in the free list; otherwise create the `Appointment` with
`status: "PENDING"`. Serializable isolation is what actually closes the
double-booking race from Review Focus — a plain read-then-insert inside
a default-isolation transaction does not, because two concurrent
transactions can each see "no conflict" before either commits. Catch
both the explicit throw and a Prisma error with code `P2034`
(serialization failure under `Serializable`) and respond `409` with a
message the client can show ("Esse horário acabou de ser preenchido,
escolha outro.").

- [ ] **Step 3: Implement `app/agendar/page.tsx`**

Client component with a 4-step form: service select (shows
`formatPriceCents`) → barber select (`Barbeiro 1` / `Barbeiro 2` /
"Tanto faz") → date picker (next 14 days, skipping days where
`/api/business-hours` says `closed`) + slot grid fetched from
`/api/available-slots` → name + phone fields and submit to
`/api/appointments`. On `201`, shows a confirmation screen ("Agendamento
enviado! Aguardando confirmação do barbeiro."). On `409`, reloads the
slot grid and shows "Esse horário acabou de ser preenchido, escolha
outro."

- [ ] **Step 4: Manually verify the golden path**

Run `npm run dev`, go to `/agendar`, book an appointment for tomorrow
with "Tanto faz", confirm success screen appears and a `PENDING`
`Appointment` row exists (check via `npx prisma studio`).

- [ ] **Step 5: Manually verify the Review Focus cases**

- Open `/agendar` in two browser tabs, pick the same barber/date/slot in
  both, submit both within a few seconds of each other: confirm exactly
  one succeeds and the other shows the "preenchido" message.
- Using `curl` or the browser devtools console, `POST` directly to
  `/api/appointments` with a `startMinutes` outside business hours (e.g.
  `60`) and with an empty `clientPhone`: confirm both return `400`.
- Decline an appointment (requires Task 8; if Task 8 isn't built yet,
  update the row's `status` to `DECLINED` directly via `prisma studio`)
  and confirm its former slot shows up again in `/api/available-slots`.

- [ ] **Step 6: Commit**

```bash
git add app/api/available-slots app/api/appointments app/agendar
git commit -m "feat: add public booking flow with availability and conflict checks"
```

---

## Task 8: Admin dashboard — list, confirm, decline

**Files:**
- Create: `app/api/admin/appointments/route.ts`
- Create: `app/api/admin/appointments/[id]/route.ts`
- Create: `app/api/admin/blocked-slots/route.ts`
- Create: `app/api/admin/blocked-slots/[id]/route.ts`
- Create: `app/admin/page.tsx`

**Interfaces:**
- Consumes: `prisma` (Task 1), `minutesToHHMM`, `weekdayNamePt` (Task 2);
  protected by `middleware.ts` (Task 5).
- Produces: `GET /api/admin/appointments?status=PENDING|CONFIRMED|DECLINED|ALL&date=YYYY-MM-DD`
  → appointment list with joined barber/service names; `PATCH
  /api/admin/appointments/[id]` body `{ status: "CONFIRMED" |
  "DECLINED" }` → `200 { id, status }`; `GET
  /api/admin/blocked-slots?barberId=...&date=YYYY-MM-DD` → list for that
  barber/date; `POST /api/admin/blocked-slots` body `{ barberId, date,
  startMinutes, endMinutes, reason? }` → `201 { id }` (so a barber can
  block out time for a walk-in/ordem-de-chegada customer); `DELETE
  /api/admin/blocked-slots/[id]` → `200 { ok: true }`.

- [ ] **Step 1: Implement `GET /api/admin/appointments`**

Queries `prisma.appointment.findMany` with `include: { barber: true,
service: true }`, filtered by `status` (default `PENDING`) and
optionally by `date`, ordered by `date` then `startMinutes` ascending.

- [ ] **Step 2: Implement `PATCH /api/admin/appointments/[id]`**

Validates `status` is `"CONFIRMED"` or `"DECLINED"`, updates the row,
returns the new `{ id, status }`; 404 if the id doesn't exist.

- [ ] **Step 3: Implement `GET`/`POST /api/admin/blocked-slots` and `DELETE /api/admin/blocked-slots/[id]`**

`GET` lists `BlockedSlot`s for the given `barberId`/`date`. `POST`
creates one (used when a barber wants to hold time for a walk-in/ordem
de chegada customer); the slot is a plain busy interval, so Task 7's
`available-slots` route already excludes it once created (it reads all
`BlockedSlot`s for the barber/date alongside appointments). `DELETE`
removes one by id.

- [ ] **Step 4: Implement `app/admin/page.tsx`**

Server component: default view lists pending appointments (client name,
phone, service, barber, date, `minutesToHHMM(startMinutes)`) each with
Confirm/Decline buttons (client-side fetch to the PATCH route, then
refresh the list); tabs or a toggle to also view Confirmed/Declined; a
small per-barber "bloquear horário" form (date + start/end time +
optional reason) that posts to `/api/admin/blocked-slots`, with a list
of that barber's upcoming blocked slots, each removable; link to
`/admin/configuracoes`; a logout button posting to `/api/admin/logout`.

- [ ] **Step 5: Manually verify**

Log in at `/admin/login`, confirm the appointment created in Task 7's
verification appears under Pending, click Confirm, confirm it moves to
the Confirmed tab and its `status` is `CONFIRMED` in `prisma studio`.
Create a second test booking via `/agendar` and Decline it; confirm its
former slot becomes bookable again via `/api/available-slots` (ties to
the Review Focus item already smoke-tested in Task 7). Block a slot for
a barber via the new form, confirm that slot disappears from
`/api/available-slots` for that barber, and confirm removing the block
makes it bookable again.

- [ ] **Step 6: Commit**

```bash
git add app/api/admin/appointments app/api/admin/blocked-slots app/admin/page.tsx
git commit -m "feat: add admin dashboard with confirm/decline and manual slot blocking"
```

---

## Task 9: Admin settings — hours, barbers, days off, services

**Files:**
- Create: `app/api/admin/business-hours/route.ts`
- Create: `app/api/admin/barbers/route.ts`
- Create: `app/api/admin/barbers/[id]/days-off/route.ts`
- Create: `app/api/admin/services/route.ts`
- Create: `app/admin/configuracoes/page.tsx`

**Interfaces:**
- Consumes: `prisma` (Task 1); protected by `middleware.ts` (Task 5).
- Produces: `PUT /api/admin/business-hours` body
  `{ dayOfWeek, closed, openMinutes, closeMinutes }[]` → `200 { ok: true
  }`; `GET/PUT /api/admin/barbers` (`PUT` body
  `{ id, name, active }[]`); `GET /api/admin/barbers/[id]/days-off`,
  `POST .../days-off` body `{ date }`, `DELETE
  .../days-off?date=YYYY-MM-DD`; `GET/PUT /api/admin/services` (`PUT`
  body `{ id, name, priceCents: number | null, durationMinutes }[]`).

- [ ] **Step 1: Implement `PUT /api/admin/business-hours`**

Upserts each row by `dayOfWeek`.

- [ ] **Step 2: Implement `GET`/`PUT /api/admin/barbers`**

`GET` lists all barbers; `PUT` updates `name`/`active` per id.

- [ ] **Step 3: Implement `GET`/`POST`/`DELETE /api/admin/barbers/[id]/days-off`**

`GET` lists upcoming days off for that barber; `POST` creates one
(`@@unique` on `[barberId, date]` makes a duplicate a no-op, caught and
ignored); `DELETE` removes the one matching the `date` query param. When
`POST`ing a day off, also returns any existing `PENDING`/`CONFIRMED`
appointments for that barber on that date (`{ ok: true, existingAppointments:
[...] }`) so the UI can warn the admin — it does not touch those rows.

- [ ] **Step 4: Implement `GET`/`PUT /api/admin/services`**

`GET` lists all services; `PUT` updates `name`/`priceCents`/
`durationMinutes` per id.

- [ ] **Step 5: Implement `app/admin/configuracoes/page.tsx`**

Three sections: (1) a 7-row table (one per weekday) to toggle
closed/open and edit open/close times; (2) a barber list to rename and
to add/remove days off (date picker + list of upcoming days off per
barber, each removable) — showing the existing-appointments warning
returned by the days-off `POST` when present; (3) a service table to
edit name, price (blank = "a combinar"), and duration. Each section
saves independently to its route above.

- [ ] **Step 6: Manually verify**

Log in, open `/admin/configuracoes`: change Sunday from closed to open
9–13, confirm `/` (Task 6) now shows Sunday hours and `/agendar` offers
Sunday slots; mark a barber off for tomorrow, confirm
`/api/available-slots?barberId=<that barber>&date=tomorrow` returns `[]`
while the other barber's slots are unaffected; rename a barber and
confirm the new name shows on `/agendar` and `/admin`; set a price on
"Pigmentação" and confirm it now shows the price instead of "A
combinar" on `/`.

- [ ] **Step 7: Commit**

```bash
git add app/api/admin/business-hours app/api/admin/barbers app/api/admin/services app/admin/configuracoes
git commit -m "feat: add admin settings for hours, barbers, days off and services"
```

---

## Task 10: Deployment runbook

**Files:**
- Create: `DEPLOY.md`

- [ ] **Step 1: Write `DEPLOY.md`**

Exact steps: create a Supabase project, copy its Postgres connection
string into `DATABASE_URL`; generate `ADMIN_PASSWORD_HASH` with
`node -e "console.log(require('bcryptjs').hashSync('<escolha uma senha>', 10))"`;
generate `ADMIN_SESSION_SECRET` with
`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`;
create a Vercel project from this repo, set `DATABASE_URL`,
`ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET` as its environment
variables; run `npx prisma migrate deploy && npx prisma db seed` once
against the production `DATABASE_URL` before the first deploy.

- [ ] **Step 2: Commit**

```bash
git add DEPLOY.md
git commit -m "docs: add deployment runbook"
```
