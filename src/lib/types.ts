export type DeckAccent =
  | "indigo"
  | "emerald"
  | "amber"
  | "rose"
  | "sky"
  | "violet";

export interface DeckSummary {
  id: string;
  name: string;
  description: string;
  accent: DeckAccent;
  dailyNewLimit: number;
  createdAt: string;
  updatedAt: string;
  totalCards: number;
  newCount: number;
  learningCount: number;
  masteredCount: number;
  dueCount: number;
}

export interface Flashcard {
  id: string;
  deckId: string;
  front: string;
  back: string;
  tags: string[];
  state: number; // 0=New, 1=Learning, 2=Review, 3=Relearning
  due: string;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  lastReview: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ReviewRating = 1 | 2 | 3 | 4;

export interface StatsSummary {
  streakDays: number;
  reviewedToday: number;
  totalDue: number;
  retentionRate7d: number | null;
  dbMode: "neon" | "pglite";
  heatmap: Array<{ date: string; count: number }>;
}
