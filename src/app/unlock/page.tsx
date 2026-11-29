"use client";

import { ArrowRight, Loader2, Lock } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { emitNavStart } from "@/lib/nav-events";

function UnlockForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";

  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Incorrect passcode.");
        setSubmitting(false);
        return;
      }
      emitNavStart();
      router.push(nextPath.startsWith("/") ? nextPath : "/");
      router.refresh();
    } catch {
      setError("Network error while unlocking.");
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 text-ink">
      <div className="card-surface-highlight w-full max-w-sm rounded-2xl border border-border bg-surface p-7 sm:p-8">
        <div className="mb-6 flex items-center gap-3.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border-strong bg-surface-elevated font-serif text-xl italic text-accent">
            R
          </span>
          <div>
            <h1 className="font-serif text-2xl tracking-tight">Recall</h1>
            <p className="flex items-center gap-1.5 text-xs text-ink-secondary">
              <Lock className="h-3 w-3 text-ink-tertiary" />
              <span>Enter workspace passcode</span>
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="password"
            autoFocus
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder="Passcode"
            className="w-full rounded-lg border border-border bg-bg px-3.5 py-2.5 text-sm text-ink outline-hidden transition-colors placeholder:text-ink-tertiary focus:border-accent"
          />

          {error && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !passcode}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-accent-strong text-xs font-medium text-white shadow-xs transition-opacity hover:opacity-92 disabled:opacity-45"
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ArrowRight className="h-3.5 w-3.5" />
            )}
            <span>{submitting ? "Unlocking..." : "Unlock Recall"}</span>
          </button>
        </form>
      </div>
    </div>
  );
}

export default function UnlockPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-bg" />}>
      <UnlockForm />
    </Suspense>
  );
}
