export interface DeckDoc {
  _id: string;
  name: string;
  description: string;
  accent: string;
  dailyNewLimit: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CardDoc {
  _id: string;
  deckId: string;
  front: string;
  back: string;
  tags: string[];
  subdeck?: string;
  frontHash?: string;
  state: number;
  due: Date;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  lastReview: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReviewLogDoc {
  _id: string;
  cardId: string;
  deckId: string;
  rating: number;
  durationMs: number;
  reviewedAt: Date;
}

export interface MetaDoc {
  _id: string;
  seededAt: Date;
}
