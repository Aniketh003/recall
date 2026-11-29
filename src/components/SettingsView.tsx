"use client";

import { clsx } from "clsx";
import {
  ChevronRight,
  Keyboard,
  Lock,
  Monitor,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sun,
} from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { AiGeneratorDrawer } from "@/components/AiGeneratorDrawer";
import { AppShell } from "@/components/AppShell";
import { DeckModal } from "@/components/DeckModal";
import { ImportModal } from "@/components/ImportModal";
import { MixDecksModal } from "@/components/MixDecksModal";
import {
  usePreferences,
  type StudyTextSize,
} from "@/components/PreferencesProvider";
import { useToast } from "@/components/ToastProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { SessionRole } from "@/lib/auth";
import { emitNavStart } from "@/lib/nav-events";
import type { DeckSummary } from "@/lib/types";

const emptySubscribe = () => () => {};

interface SettingsViewProps {
  decks: DeckSummary[];
  streakDays: number;
  reviewedToday: number;
  authEnabled: boolean;
  sessionRole?: SessionRole;
  canUseAi?: boolean;
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <div className="min-w-0">
        <div className="text-sm font-medium text-ink">{label}</div>
        <p className="mt-0.5 text-xs text-ink-secondary">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={clsx(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors",
          checked
            ? "border-accent bg-accent-strong"
            : "border-border-strong bg-surface-elevated"
        )}
      >
        <span
          className={clsx(
            "inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform",
            checked ? "translate-x-5.5" : "translate-x-1"
          )}
        />
      </button>
    </div>
  );
}

export function SettingsView({
  decks,
  streakDays,
  reviewedToday,
  authEnabled,
  sessionRole = "owner",
  canUseAi = true,
}: SettingsViewProps) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { preferences, updatePreferences, resetPreferences } = usePreferences();
  const { toast } = useToast();

  const [deckModalOpen, setDeckModalOpen] = useState(false);
  const [mixOpen, setMixOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [locking, setLocking] = useState(false);

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  async function handleLock() {
    setLocking(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      emitNavStart();
      router.push("/unlock");
      router.refresh();
    } finally {
      setLocking(false);
    }
  }

  return (
    <AppShell
      decks={decks}
      streakDays={streakDays}
      reviewedToday={reviewedToday}
      authEnabled={authEnabled}
      sessionRole={sessionRole}
      canUseAi={canUseAi}
      onNewDeck={() => setDeckModalOpen(true)}
      onOpenMix={() => setMixOpen(true)}
      onOpenImport={() => setImportOpen(true)}
      onOpenAi={canUseAi ? () => setAiOpen(true) : undefined}
    >
      <main className="mx-auto max-w-4xl space-y-8 px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
        {/* Header */}
        <section className="space-y-3 border-b border-border pb-6">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-tertiary"
          >
            <Link href="/" className="transition-colors hover:text-ink">
              Library
            </Link>
            <ChevronRight className="h-3 w-3" />
            <span className="text-ink-secondary">Settings</span>
          </nav>

          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <h1 className="font-serif text-3xl tracking-tight text-ink sm:text-4xl">
                Settings &amp; Preferences
              </h1>
              <p className="mt-1 text-sm text-ink-secondary">
                Customize appearance, study session behavior, daily goals, and
                shortcuts.
              </p>
            </div>

            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={() => {
                resetPreferences();
                toast("Preferences reset to defaults", "success");
              }}
            >
              Reset Defaults
            </Button>
          </div>
        </section>

        {/* 1. Appearance */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Sun className="h-4 w-4 text-accent" />
            <h2 className="font-serif text-xl tracking-tight text-ink">
              Appearance
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(
              [
                {
                  id: "dark",
                  label: "Dark (Primary)",
                  desc: "Low-glare charcoal canvas for long sessions",
                  icon: <Moon className="h-4 w-4" />,
                },
                {
                  id: "light",
                  label: "Light Paper",
                  desc: "Warm editorial paper palette for daylight",
                  icon: <Sun className="h-4 w-4" />,
                },
                {
                  id: "system",
                  label: "System Match",
                  desc: "Follow your OS light/dark schedule",
                  icon: <Monitor className="h-4 w-4" />,
                },
              ] as const
            ).map((option) => {
              const active = mounted && theme === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => {
                    setTheme(option.id);
                    toast(`Theme set to ${option.label}`, "default");
                  }}
                  className={clsx(
                    "flex flex-col items-start rounded-xl border p-4 text-left transition-colors",
                    active
                      ? "border-accent bg-accent/10"
                      : "border-border bg-surface hover:border-border-strong"
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className={clsx(
                        "flex h-8 w-8 items-center justify-center rounded-lg border",
                        active
                          ? "border-accent/40 bg-accent/15 text-accent"
                          : "border-border bg-bg text-ink-secondary"
                      )}
                    >
                      {option.icon}
                    </span>
                    {active && <Badge variant="accent">Active</Badge>}
                  </div>
                  <div className="mt-3 text-sm font-medium text-ink">
                    {option.label}
                  </div>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    {option.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Study Experience */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-accent" />
            <h2 className="font-serif text-xl tracking-tight text-ink">
              Study Experience
            </h2>
          </div>

          <div className="divide-y divide-border rounded-xl border border-border bg-surface px-5">
            {/* Daily Goal */}
            <div className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
              <div>
                <div className="text-sm font-medium text-ink">
                  Daily Review Goal
                </div>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Target reviews per day shown on your Dashboard and sidebar.
                </p>
              </div>
              <div className="inline-flex flex-wrap gap-1.5">
                {[10, 20, 30, 50, 100].map((goal) => (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => {
                      updatePreferences({ dailyGoal: goal });
                      toast(`Daily goal updated to ${goal}`, "success");
                    }}
                    className={clsx(
                      "rounded-lg border px-2.5 py-1.5 font-mono text-xs transition-colors",
                      preferences.dailyGoal === goal
                        ? "border-accent bg-accent/12 font-medium text-accent"
                        : "border-border bg-bg text-ink-secondary hover:border-border-strong hover:text-ink"
                    )}
                  >
                    {goal}
                  </button>
                ))}
              </div>
            </div>

            {/* Card Text Size */}
            <div className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
              <div>
                <div className="text-sm font-medium text-ink">
                  Study Card Font Size
                </div>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Default typography scale for flashcards (also toggleable
                  mid-session with A).
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-border bg-bg p-0.5">
                {(
                  [
                    { id: "sm", label: "Compact" },
                    { id: "md", label: "Default" },
                    { id: "lg", label: "Large" },
                  ] as const satisfies ReadonlyArray<{
                    id: StudyTextSize;
                    label: string;
                  }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updatePreferences({ textSize: item.id })}
                    className={clsx(
                      "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                      preferences.textSize === item.id
                        ? "bg-surface text-ink shadow-2xs"
                        : "text-ink-secondary hover:text-ink"
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <ToggleRow
              label="Show FSRS Interval Previews"
              description="Display next scheduled interval (e.g. 1d, 4d) inside Again, Hard, Good, and Easy buttons."
              checked={preferences.showIntervals}
              onChange={(val) => updatePreferences({ showIntervals: val })}
            />

            <ToggleRow
              label="Show Keyboard Shortcut Hints"
              description="Render subtle Space and 1–4 keycap indicators in the study dock."
              checked={preferences.showShortcutHints}
              onChange={(val) => updatePreferences({ showShortcutHints: val })}
            />

            <ToggleRow
              label="Question Recap on Answer Side"
              description="Keep a compact one-line prompt summary pinned at the top after flipping a card."
              checked={preferences.showQuestionRecap}
              onChange={(val) => updatePreferences({ showQuestionRecap: val })}
            />

            <ToggleRow
              label="Reduced Card Flip Motion"
              description="Use a crisp crossfade instead of a 3D Y-axis rotation when revealing answers."
              checked={preferences.reduceFlipMotion}
              onChange={(val) => updatePreferences({ reduceFlipMotion: val })}
            />
          </div>
        </section>

        {/* 3. Keyboard Shortcuts */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-accent" />
            <h2 className="font-serif text-xl tracking-tight text-ink">
              Keyboard Shortcuts
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="divide-y divide-border rounded-xl border border-border bg-surface px-4 text-xs">
              {[
                { key: "⌘K / Ctrl+K", desc: "Open Command Palette" },
                { key: "N", desc: "Open Quick Add inside a deck" },
                { key: "⌘↵ / Ctrl+↵", desc: "Save Quick Add card" },
                { key: "Esc", desc: "Close dialog or exit study" },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <span className="text-ink-secondary">{item.desc}</span>
                  <kbd className="rounded border border-border bg-bg px-2 py-0.5 font-mono text-[11px] text-ink">
                    {item.key}
                  </kbd>
                </div>
              ))}
            </div>

            <div className="divide-y divide-border rounded-xl border border-border bg-surface px-4 text-xs">
              {[
                { key: "Space", desc: "Flip study card" },
                { key: "1 / 2 / 3 / 4", desc: "Rate Again, Hard, Good, Easy" },
                { key: "E / S", desc: "Edit card or shuffle remaining" },
                { key: "?", desc: "Open shortcuts guide in study" },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <span className="text-ink-secondary">{item.desc}</span>
                  <kbd className="rounded border border-border bg-bg px-2 py-0.5 font-mono text-[11px] text-ink">
                    {item.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 4. Session & Security */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-accent" />
            <h2 className="font-serif text-xl tracking-tight text-ink">
              Session &amp; Security
            </h2>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-surface p-5 sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-ink">
                  Workspace Passcode Lock
                </span>
                <Badge variant={authEnabled ? "success" : "neutral"}>
                  {authEnabled ? "Enabled" : "Not configured"}
                </Badge>
                {authEnabled && (
                  <Badge variant={sessionRole === "owner" ? "accent" : "warning"}>
                    {sessionRole === "owner"
                      ? "Owner (Full access)"
                      : "Guest mode (Import & Study)"}
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-xs text-ink-secondary">
                {authEnabled
                  ? sessionRole === "guest"
                    ? "Signed in as Guest. You can study, manage decks, and import Anki .apkg or text files; AI Studio is disabled."
                    : "This workspace is protected by an HMAC-signed session cookie."
                  : "Set APP_PASSCODE and AUTH_SECRET in your environment to lock access."}
              </p>
            </div>

            {authEnabled && (
              <Button
                variant="secondary"
                size="sm"
                loading={locking}
                leftIcon={<Lock className="h-3.5 w-3.5" />}
                onClick={handleLock}
              >
                Lock Session Now
              </Button>
            )}
          </div>
        </section>
      </main>

      <DeckModal
        open={deckModalOpen}
        onClose={() => setDeckModalOpen(false)}
        onSaved={(savedDeck) => {
          toast(`Created "${savedDeck.name}"`, "success");
          emitNavStart();
          router.push(`/decks/${savedDeck.id}`);
        }}
      />

      <ImportModal
        open={importOpen}
        decks={decks}
        onClose={() => setImportOpen(false)}
        onImported={(deckId, insertedCount) => {
          toast(
            `Imported ${insertedCount} card${insertedCount === 1 ? "" : "s"}`,
            "success"
          );
          emitNavStart();
          router.push(`/decks/${deckId}`);
        }}
      />

      {canUseAi && (
        <AiGeneratorDrawer
          open={aiOpen}
          decks={decks}
          onClose={() => setAiOpen(false)}
          onSaved={(deckId, insertedCount) => {
            toast(
              `Added ${insertedCount} AI card${insertedCount === 1 ? "" : "s"}`,
              "success"
            );
            emitNavStart();
            router.push(`/decks/${deckId}`);
          }}
        />
      )}

      <MixDecksModal
        open={mixOpen}
        decks={decks}
        onClose={() => setMixOpen(false)}
      />
    </AppShell>
  );
}
