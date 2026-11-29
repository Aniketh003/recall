import { SettingsView } from "@/components/SettingsView";
import { isAuthEnabled } from "@/lib/auth";
import { getServerSessionRole } from "@/lib/auth-server";
import { isMongoConfigured } from "@/lib/db";
import { getStatsSummary, listDeckSummaries } from "@/lib/queries";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  if (!isMongoConfigured()) {
    redirect("/");
  }

  const [decks, stats, sessionRole] = await Promise.all([
    listDeckSummaries(),
    getStatsSummary(),
    getServerSessionRole(),
  ]);

  return (
    <SettingsView
      decks={decks}
      streakDays={stats.streakDays}
      reviewedToday={stats.reviewedToday}
      authEnabled={isAuthEnabled()}
      sessionRole={sessionRole}
      canUseAi={sessionRole === "owner"}
    />
  );
}
