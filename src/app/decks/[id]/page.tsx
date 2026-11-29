import { notFound } from "next/navigation";
import { DeckDetailView } from "@/components/DeckDetailView";
import { isAuthEnabled } from "@/lib/auth";
import { getDeckWithCards, listDeckSummaries } from "@/lib/queries";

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

  const [detail, allDecks] = await Promise.all([
    getDeckWithCards(id),
    listDeckSummaries(),
  ]);

  if (!detail) {
    notFound();
  }

  return (
    <DeckDetailView
      initialDeck={detail.deck}
      initialCards={detail.cards}
      allDecks={allDecks}
      authEnabled={isAuthEnabled()}
    />
  );
}
