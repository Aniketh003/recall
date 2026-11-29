import { cookies } from "next/headers";
import {
  AUTH_COOKIE_NAME,
  getSessionFromToken,
  isAuthEnabled,
  type SessionRole,
} from "@/lib/auth";

export async function getServerSessionRole(): Promise<SessionRole> {
  if (!isAuthEnabled()) return "owner";
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  const session = await getSessionFromToken(token);
  return session.valid ? session.role : "guest";
}
