import { SettingsView } from "@/components/SettingsView";
import { isAuthEnabled } from "@/lib/auth";
import { isMongoConfigured } from "@/lib/db";
import { getStatsSummary, listDeckSummaries } from "@/lib/queries";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  if (!isMongoConfigured()) {
    redirect("/");
  }

  const [decks, stats] = await Promise.all([
    listDeckSummaries(),
    getStatsSummary(),
  ]);

  return (
    <SettingsView
      decks={decks}
      streakDays={stats.streakDays}
      reviewedToday={stats.reviewedToday}
      authEnabled={isAuthEnabled()}
    />
  );
}
