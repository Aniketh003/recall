import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AUTH_COOKIE_NAME,
  constantTimeEqual,
  createSessionToken,
  isAuthEnabled,
  type SessionRole,
} from "@/lib/auth";

const UnlockSchema = z.object({
  passcode: z.string().min(1, "Passcode is required"),
});

export async function POST(request: Request) {
  if (!isAuthEnabled()) {
    return NextResponse.json({
      ok: true,
      authEnabled: false,
      role: "owner",
    });
  }

  try {
    const body = (await request.json()) as unknown;
    const parsed = UnlockSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter your passcode." },
        { status: 400 }
      );
    }

    const submitted = parsed.data.passcode.trim();
    const ownerPasscode = process.env.APP_PASSCODE?.trim() ?? "";
    const guestPasscode = process.env.GUEST_PASSCODE?.trim() ?? "";

    let role: SessionRole | null = null;
    if (ownerPasscode && constantTimeEqual(submitted, ownerPasscode)) {
      role = "owner";
    } else if (guestPasscode && constantTimeEqual(submitted, guestPasscode)) {
      role = "guest";
    }

    if (!role) {
      return NextResponse.json(
        { error: "Incorrect passcode." },
        { status: 401 }
      );
    }

    const token = await createSessionToken(role);
    const response = NextResponse.json({
      ok: true,
      authEnabled: true,
      role,
    });
    response.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
      maxAge: 30 * 24 * 60 * 60,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: "Unable to verify passcode." },
      { status: 400 }
    );
  }
}
