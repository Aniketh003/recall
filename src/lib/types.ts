export type DeckAccent =
  | "indigo"
  | "emerald"
  | "amber"
  | "rose"
  | "sky"
  | "violet";

export interface DeckFolderNode {
  name: string;
  path: string;
  totalCards: number;
  newCount: number;
  learningCount: number;
  dueCount: number;
  children: DeckFolderNode[];
}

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
  folders?: DeckFolderNode[];
}

export interface Flashcard {
  id: string;
  deckId: string;
  front: string;
  back: string;
  tags: string[];
  subdeck?: string;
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
  dbMode: "mongodb";
  heatmap: Array<{ date: string; count: number }>;
}
