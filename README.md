# Recall

**Minimal, keyboard-first Front/Back spaced-repetition flashcards** — built for CS, Medical, and Architecture students.

Powered by **Next.js 16 (App Router)**, **Tailwind CSS v4**, **MongoDB Atlas**, **FSRS** (`ts-fsrs`), and **Gemini AI**.

---

## Features

- **Decks & Front/Back Cards** — Clean editorial dark mode (with light mode toggle) and responsive mobile thumb-dock + bottom-sheet controls, installable as a PWA.
- **FSRS Spaced Repetition (`ts-fsrs`)** — Modern memory scheduler with live interval previews (`Again`, `Hard`, `Good`, `Easy`), in-session re-queueing, and **Cram Mode**.
- **Mix & Shuffle Decks (`/study`)** — Select two or more decks, shuffle cards across them, see source-deck badges on every card, and summarize multiple subjects in one session.
- **Rich Study Cards**:
  - **Markdown & Syntax-Highlighted Code** (`react-markdown`, `remark-gfm`, `rehype-highlight`)
  - **LaTeX Math** (`remark-math` + `rehype-katex`)
  - **Inline Cloze Recall** (`{{c1::answer::hint}}` masked on Front, revealed on Back)
  - **Diagram Upload / Clipboard Paste + Zoom Lightbox** (automatic client-side WebP/JPEG compression for anatomy plates, ECG strips, floor plans, and structural details)
  - **Adjustable Study Font Size** (`A` toggle: `sm` / `md` / `lg`)
- **Import & Export** — Drag-and-drop **official Anki Shared Decks (`.apkg`)** (client-side SQLite + Zstd `.anki21b` support, embedded compressed diagrams, Cloze cards, and sub-deck tags) as well as **Anki `.txt`/`.tsv`**, **RFC-4180 `.csv`**, **`.json`**, or custom-delimited pairs (`::`, `|`, `;`, Tab).
- **Built-in Gemini AI Flashcard Generator** — Generate cards from a **Topic**, **Pasted Notes**, or **PDF Upload** (up to 15 MB) with domain-tuned presets (**Concise Recall**, **Medical / Clinical**, **Architecture / Design**, **Engineering / CS**, **Exam Q&A**) and an interactive review step before saving.
- **Personal Passcode Lock** — Optional HMAC-SHA256 `HttpOnly` cookie gate (`APP_PASSCODE`) protecting all pages and API routes while keeping `/api/health` open for uptime checks.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js 16 (App Router), React 19, TypeScript |
| **Styling** | Tailwind CSS v4, `next-themes`, Lucide icons |
| **Database** | MongoDB Atlas (`mongodb` official Node.js driver) |
| **Spaced Repetition** | `ts-fsrs` |
| **AI Generation** | `@google/genai` (`gemini-2.5-flash`) |
| **Card Rendering** | `react-markdown`, `remark-gfm`, `remark-math`, `rehype-katex`, `rehype-highlight` |
| **Auth** | Web Crypto HMAC-SHA256 signed session cookie (`src/proxy.ts`) |

---

## Setup & Deployment

### 1. MongoDB Atlas Free Tier (M0)
1. Create a free M0 cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Under **Security → Database Access**, create a database user with read/write access.
3. Under **Security → Network Access**, allow `0.0.0.0/0` so Vercel serverless functions can connect.
4. Click **Connect → Drivers** and copy your `mongodb+srv://...` connection string.

### 2. Environment Variables
Copy `.env.example` to `.env.local` locally (and configure the same variables in **Vercel Project Settings → Environment Variables**):

| Variable | Description |
| :--- | :--- |
| `MONGODB_URI` | MongoDB Atlas `mongodb+srv://...` connection string |
| `MONGODB_DB` | Database name (defaults to `recall`) |
| `GEMINI_API_KEY` | Gemini API key for Topic, Notes, and PDF card generation |
| `GEMINI_MODEL` | Model name (defaults to `gemini-2.5-flash`) |
| `APP_PASSCODE` | Optional owner passcode to lock the app behind `/unlock` (full access including AI Studio) |
| `GUEST_PASSCODE` | Optional guest passcode allowing study, deck management, and `.apkg`/text import without AI Studio |
| `AUTH_SECRET` | Random 32+ byte hex secret for signing session cookies |

Indexes and the `"Welcome to Recall"` starter deck are created automatically on first database connection. Health check endpoint: `GET /api/health`.

### 3. Run Locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Keyboard Shortcuts

- `Space` — Flip card
- `1` `2` `3` `4` — Rate **Again / Hard / Good / Easy**
- `E` — Quick-edit current card during study
- `S` — Shuffle remaining cards
- `Esc` — Exit study session
- `⌘K` / `Ctrl+K` — Open Command Palette
- `⌘↵` / `Ctrl+↵` — Save card in Quick Add
