import { NextResponse } from "next/server";
import { isAuthEnabled } from "@/lib/auth";
import { getServerSessionRole } from "@/lib/auth-server";

export async function GET() {
  return NextResponse.json({
    authEnabled: isAuthEnabled(),
    role: await getServerSessionRole(),
  });
}
