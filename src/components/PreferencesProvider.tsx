"use client";

import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
} from "react";

export type StudyTextSize = "sm" | "md" | "lg";

export interface RecallPreferences {
  dailyGoal: number;
  textSize: StudyTextSize;
  showIntervals: boolean;
  showShortcutHints: boolean;
  showQuestionRecap: boolean;
  reduceFlipMotion: boolean;
}

const STORAGE_KEY = "recall_preferences_v1";
const LEGACY_TEXT_SIZE_KEY = "recall_study_text_size";
const PREF_EVENT = "recall:preferences-changed";

const DEFAULT_PREFERENCES: RecallPreferences = {
  dailyGoal: 20,
  textSize: "md",
  showIntervals: true,
  showShortcutHints: true,
  showQuestionRecap: true,
  reduceFlipMotion: false,
};

let cachedRawSnapshot: string | null = null;
let cachedParsed: RecallPreferences = DEFAULT_PREFERENCES;

function readPreferencesSnapshot(): RecallPreferences {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const legacySize = window.localStorage.getItem(LEGACY_TEXT_SIZE_KEY);
      if (legacySize === "sm" || legacySize === "lg") {
        if (cachedRawSnapshot !== `__legacy:${legacySize}`) {
          cachedRawSnapshot = `__legacy:${legacySize}`;
          cachedParsed = { ...DEFAULT_PREFERENCES, textSize: legacySize };
        }
        return cachedParsed;
      }
      return DEFAULT_PREFERENCES;
    }

    if (raw === cachedRawSnapshot) {
      return cachedParsed;
    }

    const parsed = JSON.parse(raw) as Partial<RecallPreferences>;
    const goal =
      typeof parsed.dailyGoal === "number" &&
      Number.isFinite(parsed.dailyGoal) &&
      parsed.dailyGoal >= 5 &&
      parsed.dailyGoal <= 200
        ? Math.round(parsed.dailyGoal)
        : DEFAULT_PREFERENCES.dailyGoal;
    const textSize: StudyTextSize =
      parsed.textSize === "sm" || parsed.textSize === "lg"
        ? parsed.textSize
        : "md";

    cachedRawSnapshot = raw;
    cachedParsed = {
      dailyGoal: goal,
      textSize,
      showIntervals:
        typeof parsed.showIntervals === "boolean"
          ? parsed.showIntervals
          : DEFAULT_PREFERENCES.showIntervals,
      showShortcutHints:
        typeof parsed.showShortcutHints === "boolean"
          ? parsed.showShortcutHints
          : DEFAULT_PREFERENCES.showShortcutHints,
      showQuestionRecap:
        typeof parsed.showQuestionRecap === "boolean"
          ? parsed.showQuestionRecap
          : DEFAULT_PREFERENCES.showQuestionRecap,
      reduceFlipMotion:
        typeof parsed.reduceFlipMotion === "boolean"
          ? parsed.reduceFlipMotion
          : DEFAULT_PREFERENCES.reduceFlipMotion,
    };
    return cachedParsed;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function getServerSnapshot(): RecallPreferences {
  return DEFAULT_PREFERENCES;
}

function subscribePreferences(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key === STORAGE_KEY || e.key === LEGACY_TEXT_SIZE_KEY) {
      callback();
    }
  };
  const onCustom = () => callback();
  window.addEventListener("storage", onStorage);
  window.addEventListener(PREF_EVENT, onCustom);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(PREF_EVENT, onCustom);
  };
}

interface PreferencesContextValue {
  preferences: RecallPreferences;
  updatePreferences: (patch: Partial<RecallPreferences>) => void;
  resetPreferences: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue>({
  preferences: DEFAULT_PREFERENCES,
  updatePreferences: () => {},
  resetPreferences: () => {},
});

export function PreferencesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const preferences = useSyncExternalStore(
    subscribePreferences,
    readPreferencesSnapshot,
    getServerSnapshot
  );

  const updatePreferences = useCallback(
    (patch: Partial<RecallPreferences>) => {
      if (typeof window === "undefined") return;
      const current = readPreferencesSnapshot();
      const next: RecallPreferences = { ...current, ...patch };
      const serialized = JSON.stringify(next);
      cachedRawSnapshot = serialized;
      cachedParsed = next;
      window.localStorage.setItem(STORAGE_KEY, serialized);
      if (patch.textSize) {
        window.localStorage.setItem(LEGACY_TEXT_SIZE_KEY, patch.textSize);
      }
      window.dispatchEvent(new Event(PREF_EVENT));
    },
    []
  );

  const resetPreferences = useCallback(() => {
    if (typeof window === "undefined") return;
    cachedRawSnapshot = null;
    cachedParsed = DEFAULT_PREFERENCES;
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_TEXT_SIZE_KEY);
    window.dispatchEvent(new Event(PREF_EVENT));
  }, []);

  return (
    <PreferencesContext.Provider
      value={{ preferences, updatePreferences, resetPreferences }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  return useContext(PreferencesContext);
}
