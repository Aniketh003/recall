import { notFound } from "next/navigation";
import { StudySession } from "@/components/StudySession";
import { getDeckWithCards } from "@/lib/queries";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function StudyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ mode?: string; subdeck?: string }>;
}) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const sp = await searchParams;
  const mode = sp.mode === "cram" ? "cram" : "study";
  const subdeck = sp.subdeck?.trim() || undefined;

  const detail = await getDeckWithCards(id, { mode, subdeck });
  if (!detail) {
    notFound();
  }

  return (
    <StudySession
      key={`${id}:${mode}:${subdeck ?? ""}:${detail.cards.map((c) => c.id).join(",")}:${detail.remainingIds.length}`}
      deck={detail.deck}
      initialQueue={detail.cards}
      initialRemainingIds={detail.remainingIds}
      allCardsCount={detail.deck.totalCards}
      mode={mode}
      subdeck={subdeck}
      backHref={
        subdeck
          ? `/decks/${id}?subdeck=${encodeURIComponent(subdeck)}`
          : `/decks/${id}`
      }
    />
  );
}
