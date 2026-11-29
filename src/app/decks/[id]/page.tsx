import { notFound } from "next/navigation";
import { DeckDetailView } from "@/components/DeckDetailView";
import { isAuthEnabled } from "@/lib/auth";
import {
  getDeckWithCards,
  getStatsSummary,
  listDeckSummaries,
} from "@/lib/queries";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function DeckPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const [detail, allDecks, stats] = await Promise.all([
    getDeckWithCards(id),
    listDeckSummaries(),
    getStatsSummary(),
  ]);

  if (!detail) {
    notFound();
  }

  return (
    <DeckDetailView
      initialDeck={detail.deck}
      initialCards={detail.cards}
      allDecks={allDecks}
      streakDays={stats.streakDays}
      reviewedToday={stats.reviewedToday}
      authEnabled={isAuthEnabled()}
    />
  );
}
