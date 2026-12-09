import { NextRequest, NextResponse } from "next/server";
import { verifyPassword, signSessionToken } from "@/lib/auth";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

export async function POST(request: NextRequest) {
  let password: unknown;
  try {
    const body = await request.json();
    password = body?.password;
  } catch {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const passwordHash = process.env.ADMIN_PASSWORD_HASH;
  const sessionSecret = process.env.ADMIN_SESSION_SECRET;

  if (typeof password !== "string" || !passwordHash || !sessionSecret) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const isValid = await verifyPassword(password, passwordHash);
  if (!isValid) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const token = signSessionToken(sessionSecret, SESSION_MAX_AGE_SECONDS);

  const response = NextResponse.json({ ok: true });
  response.cookies.set("admin_session", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return response;
}
