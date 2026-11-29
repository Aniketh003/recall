import { redirect } from "next/navigation";
import { StudySession } from "@/components/StudySession";
import { getMultiDeckStudyQueue } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function MultiDeckStudyPage({
  searchParams,
}: {
  searchParams: Promise<{
    decks?: string;
    mode?: string;
    shuffle?: string;
    limit?: string;
  }>;
}) {
  const sp = await searchParams;
  const deckIds = (sp.decks ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (deckIds.length === 0) {
    redirect("/");
  }

  const mode = sp.mode === "study" ? "study" : "cram";
  const shuffle = sp.shuffle !== "0";
  const rawLimit = Number(sp.limit);
  const limit =
    Number.isInteger(rawLimit) && rawLimit > 0
      ? Math.min(500, rawLimit)
      : undefined;

  const result = await getMultiDeckStudyQueue(deckIds, {
    mode,
    shuffle,
    limit,
  });

  if (!result) {
    redirect("/");
  }

  return (
    <StudySession
      key={`${deckIds.join(",")}:${mode}:${shuffle ? "1" : "0"}:${limit ?? "all"}`}
      decks={result.decks}
      initialQueue={result.cards}
      initialRemainingIds={result.remainingIds}
      allCardsCount={result.totalAvailable}
      mode={mode}
      backHref="/"
      isShuffled={shuffle}
    />
  );
}
