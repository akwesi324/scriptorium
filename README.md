# Scriptorium — Puritan & Patristic Digital Library & Bookstore

An **online-only** cross-platform web and mobile digital bookstore and theological library ("Barnes & Noble for the Puritans & Church Fathers").

## Architecture

- **`backend/` (Python FastAPI + SQLite + FTS5)**:
  - Relational catalog: *Era → Author → Work (Book / Sermon / Letter) → Chapters*
  - Full-text & Scripture reference search (`"Romans 8"`, `"John Owen"`, `"Augustine"`)
  - Real on-the-fly **PDF** (`%PDF-1.4`) and **EPUB** (`application/epub+zip`) export for external readers (**Foxit PDF Reader**, **Adobe Acrobat Reader**, **Aquile Reader**, **Lithium**)
  - Cloud-synced user accounts, **My Library**, Cart/Checkout, Wishlist, reading progress, and highlights/margin notes
- **`web/` (React + Vite + TypeScript)**:
  - Library with real page addresses, search by verse, author or theme, author pages, and a full-page reader (three papers, five text sizes, arrow keys, notes from selected text)
  - Without an account, a reader's shelf, place and notes are kept in their own browser
- **`backend/books/`**: complete modern novels, one Markdown file per chapter. Add a folder with a `book.json` to publish another
- **`mobile/` (React Native + Expo + TypeScript)**:
  - Full mobile parity with cloud-synced library, online reader, and external reader handoff (`Linking.openURL`)

## Hosted site (Vercel)

`vercel.json` serves `web/dist` and runs the API from `api/index.py` with `SCRIPTORIUM_HOSTED=1`. That mode:

- rebuilds the catalogue on start and turns accounts, cart and checkout off, because Vercel has no lasting disk
- leaves out works that name manuscripts or shelfmarks nobody has verified

It is live at https://scriptorium-alpha.vercel.app. Release with `vercel deploy --prod`, from a folder linked to the `scriptorium` project.

## Running Locally

### 1. Backend API (port 8090)
```bash
cd backend
pip install -r requirements.txt
python -m uvicorn app.main:app --host 0.0.0.0 --port 8090
```

### 2. Web App (port 5174)
```bash
cd web
npm install
npm run dev
```

### 3. Mobile App (Expo)
```bash
cd mobile
npm install
npm start
```

Demo Scholar account: `scholar@scriptorium.org` / `grace1517`

<img src="web/public/black-ninja.svg" alt="" width="44" align="middle"> © Masked Group 2026. All rights reserved.
