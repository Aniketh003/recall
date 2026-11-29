import type { Metadata, Viewport } from "next";
import { Instrument_Serif, Inter, JetBrains_Mono } from "next/font/google";
import { PreferencesProvider } from "@/components/PreferencesProvider";
import { SmoothScrollProvider } from "@/components/SmoothScrollProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ToastProvider } from "@/components/ToastProvider";
import { TopProgressBar } from "@/components/TopProgressBar";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  title: {
    default: "Recall — Spaced-Repetition Workspace",
    template: "%s · Recall",
  },
  description:
    "Minimal, keyboard-first spaced-repetition flashcards with FSRS scheduling, Markdown/Code/LaTeX cards, Anki .apkg import, and Gemini AI generation.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Recall",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0d" },
    { media: "(prefers-color-scheme: light)", color: "#f9f8f5" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${instrumentSerif.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-bg text-ink antialiased">
        <ThemeProvider>
          <PreferencesProvider>
            <ToastProvider>
              <SmoothScrollProvider>
                <TopProgressBar />
                {children}
              </SmoothScrollProvider>
            </ToastProvider>
          </PreferencesProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
