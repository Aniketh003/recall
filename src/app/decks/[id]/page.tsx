import { notFound } from "next/navigation";
import { DeckDetailView } from "@/components/DeckDetailView";
import { isAuthEnabled } from "@/lib/auth";
import { getServerSessionRole } from "@/lib/auth-server";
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
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ subdeck?: string }>;
}) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const sp = await searchParams;
  const subdeck = sp.subdeck?.trim() || undefined;

  const [detail, allDecks, stats, sessionRole] = await Promise.all([
    getDeckWithCards(id, {
      limit: 24,
      offset: 0,
      sort: "due",
      subdeck,
      includeCards: false,
    }),
    listDeckSummaries(),
    getStatsSummary(),
    getServerSessionRole(),
  ]);

  if (!detail) {
    notFound();
  }

  return (
    <DeckDetailView
      initialDeck={detail.deck}
      initialCards={detail.cards}
      initialTotalMatching={detail.totalMatching}
      initialNextOffset={detail.nextOffset}
      initialHasMore={detail.hasMore}
      initialSubdeck={subdeck ?? null}
      allDecks={allDecks}
      streakDays={stats.streakDays}
      reviewedToday={stats.reviewedToday}
      authEnabled={isAuthEnabled()}
      sessionRole={sessionRole}
      canUseAi={sessionRole === "owner"}
    />
  );
}
