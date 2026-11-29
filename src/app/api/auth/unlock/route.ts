import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AUTH_COOKIE_NAME,
  constantTimeEqual,
  createSessionToken,
  isAuthEnabled,
} from "@/lib/auth";

const UnlockSchema = z.object({
  passcode: z.string().min(1, "Passcode is required"),
});

export async function POST(request: Request) {
  if (!isAuthEnabled()) {
    return NextResponse.json({ ok: true, authEnabled: false });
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

    const expected = process.env.APP_PASSCODE?.trim() ?? "";
    if (!constantTimeEqual(parsed.data.passcode.trim(), expected)) {
      return NextResponse.json(
        { error: "Incorrect passcode." },
        { status: 401 }
      );
    }

    const token = await createSessionToken();
    const response = NextResponse.json({ ok: true, authEnabled: true });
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
