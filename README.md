# Recall

A minimal, keyboard-first Front/Back flashcard app built with **Next.js 16**, **Tailwind CSS v4**, **Drizzle ORM + Neon Postgres** (with automatic local **PGlite** fallback), **FSRS** (`ts-fsrs`) spaced repetition, and **Gemini AI** card generation.

## Quickstart (Local)

No external database is required locally—when `DATABASE_URL` is unset, Recall automatically uses embedded Postgres in `.data/pglite` and seeds a starter deck.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Cloud Sync & Environment Variables

Copy `.env.example` to `.env.local` (or configure in Vercel Project Settings):

| Variable | Purpose |
| :--- | :--- |
| `DATABASE_URL` | Neon Postgres connection string for cloud sync across Mac & phone |
| `GEMINI_API_KEY` | Google AI Studio key (`AIza...`) for Topic / Notes / PDF card generation |
| `GEMINI_MODEL` | Defaults to `gemini-2.5-flash` |
| `APP_PASSCODE` | Optional passcode to lock the app behind `/unlock` |
| `AUTH_SECRET` | Random 32+ char secret for HMAC-SHA256 session cookies |

Push schema to Neon if desired (the app also runs idempotent `CREATE TABLE IF NOT EXISTS` on boot):

```bash
npx drizzle-kit push
```

## Import Formats

Open **Import** from the Dashboard or any Deck:
- **Anki Plain Text (`.txt` / `.tsv`)**: Export from desktop Anki via *File → Export → Notes in Plain Text*. Strips `#separator:` / `#html:` headers and converts basic HTML (`<br>`, `<b>`, `<i>`, `<code>`) to Markdown.
- **CSV (`.csv`)**: RFC-4180 compliant quoted cells, optional `front,back,tags` header.
- **JSON (`.json`)**: `{ "cards": [{ "front": "...", "back": "...", "tags": [] }] }` or a raw array.
- **Quick Paste**: Paste pairs separated by Tab, `::`, `|`, `;`, or `,`.

## Keyboard Shortcuts

- `Space` — Flip card
- `1` `2` `3` `4` — Rate **Again / Hard / Good / Easy**
- `E` — Quick-edit current card during study
- `Esc` — Exit study session
- `⌘K` / `Ctrl+K` — Command palette
- `⌘↵` / `Ctrl+↵` — Save card in Quick Add
