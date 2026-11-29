import { DeckDashboard } from "@/components/DeckDashboard";
import { isAuthEnabled } from "@/lib/auth";
import { getStatsSummary, listDeckSummaries } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [decks, stats] = await Promise.all([
    listDeckSummaries(),
    getStatsSummary(),
  ]);

  return (
    <DeckDashboard
      initialDecks={decks}
      initialStats={stats}
      authEnabled={isAuthEnabled()}
    />
  );
}
