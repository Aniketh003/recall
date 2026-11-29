import { DeckDashboard } from "@/components/DeckDashboard";
import { isAuthEnabled } from "@/lib/auth";
import { isMongoConfigured } from "@/lib/db";
import { getStatsSummary, listDeckSummaries } from "@/lib/queries";
import { Database } from "lucide-react";

export const dynamic = "force-dynamic";

function MongoSetupScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-12 text-ink">
      <div className="w-full max-w-lg rounded-3xl border border-border bg-surface p-7 shadow-2xl sm:p-9">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent/15 text-accent">
            <Database className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-serif text-3xl tracking-tight">
              Connect MongoDB Atlas
            </h1>
            <p className="text-xs text-ink-secondary">
              One quick environment variable to sync decks across Mac and phone.
            </p>
          </div>
        </div>

        <ol className="space-y-3 text-sm text-ink-secondary">
          <li className="rounded-xl border border-border bg-bg p-3.5">
            <span className="font-mono text-[11px] uppercase tracking-wider text-accent">
              1. Atlas Free Tier (M0)
            </span>
            <p className="mt-1 text-xs leading-relaxed">
              Open your MongoDB Atlas cluster →{" "}
              <strong className="text-ink">Network Access</strong> → add{" "}
              <code className="rounded bg-surface-elevated px-1.5 py-0.5 font-mono text-[11px] text-ink">
                0.0.0.0/0
              </code>{" "}
              so Vercel serverless functions can connect.
            </p>
          </li>
          <li className="rounded-xl border border-border bg-bg p-3.5">
            <span className="font-mono text-[11px] uppercase tracking-wider text-accent">
              2. Copy Connection String
            </span>
            <p className="mt-1 text-xs leading-relaxed">
              Click <strong className="text-ink">Connect → Drivers</strong> and
              copy your{" "}
              <code className="rounded bg-surface-elevated px-1.5 py-0.5 font-mono text-[11px] text-ink">
                mongodb+srv://...
              </code>{" "}
              URI.
            </p>
          </li>
          <li className="rounded-xl border border-border bg-bg p-3.5">
            <span className="font-mono text-[11px] uppercase tracking-wider text-accent">
              3. Set MONGODB_URI
            </span>
            <p className="mt-1 text-xs leading-relaxed">
              Add{" "}
              <code className="rounded bg-surface-elevated px-1.5 py-0.5 font-mono text-[11px] text-ink">
                MONGODB_URI
              </code>{" "}
              (and optionally{" "}
              <code className="rounded bg-surface-elevated px-1.5 py-0.5 font-mono text-[11px] text-ink">
                MONGODB_DB=recall
              </code>
              ) to{" "}
              <code className="rounded bg-surface-elevated px-1.5 py-0.5 font-mono text-[11px] text-ink">
                .env.local
              </code>{" "}
              or Vercel Project Settings, then refresh.
            </p>
          </li>
        </ol>
      </div>
    </div>
  );
}

export default async function HomePage() {
  if (!isMongoConfigured()) {
    return <MongoSetupScreen />;
  }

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
