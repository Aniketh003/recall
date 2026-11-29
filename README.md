# Recall

A minimal, keyboard-first Front/Back flashcard app built with **Next.js 16**, **Tailwind CSS v4**, **MongoDB Atlas**, **FSRS** (`ts-fsrs`) spaced repetition, and **Gemini AI** card generation.

## Features

- **Decks & Front/Back Cards** with Markdown, syntax-highlighted code blocks, LaTeX math, inline `{{c1::cloze}}`, and compressed diagram upload/paste with zoom lightbox.
- **Mix & Shuffle Decks** (`/study`) to interleave and summarize multiple decks in one session.
- **FSRS Spaced Repetition** (`ts-fsrs`) with live interval previews, `Again` re-queueing, and Cram Mode.
- **Import & Export**: Anki `.txt`/`.tsv`, RFC-4180 `.csv`, `.json`, and quick-pasted pairs (`::`, `|`, `;`, Tab).
- **Gemini AI Generator**: Generate cards from Topics, Notes, or PDFs with presets for Concise, Medical/Clinical, Architecture/Design, Engineering/CS, and Exam Q&A.

## Setup (Local & Vercel Production)

### 1. MongoDB Atlas Free Tier (M0)
1. Create a free M0 cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Under **Security → Database Access**, create a database user with read/write permissions.
3. Under **Security → Network Access**, add `0.0.0.0/0` so Vercel's dynamic serverless IPs can connect.
4. Click **Connect → Drivers** and copy your `mongodb+srv://...` connection string.

### 2. Environment Variables
Copy `.env.example` to `.env.local` locally (and add the same keys in **Vercel Project Settings → Environment Variables**):

| Variable | Purpose |
| :--- | :--- |
| `MONGODB_URI` | MongoDB Atlas `mongodb+srv://...` connection string |
| `MONGODB_DB` | Database name (defaults to `recall`) |
| `GEMINI_API_KEY` | Gemini API key for Topic / Notes / PDF card generation |
| `GEMINI_MODEL` | Defaults to `gemini-2.5-flash` |
| `APP_PASSCODE` | Optional personal passcode to lock the app behind `/unlock` |
| `AUTH_SECRET` | Random 32+ char secret for HMAC-SHA256 session cookies |

Indexes and the `"Welcome to Recall"` starter deck are created automatically on first connection. Health check endpoint: `GET /api/health`.

### 3. Run Locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Keyboard Shortcuts

- `Space` — Flip card
- `1` `2` `3` `4` — Rate **Again / Hard / Good / Easy**
- `E` — Quick-edit current card during study
- `S` — Shuffle remaining cards
- `Esc` — Exit study session
- `⌘K` / `Ctrl+K` — Command palette
- `⌘↵` / `Ctrl+↵` — Save card in Quick Add
