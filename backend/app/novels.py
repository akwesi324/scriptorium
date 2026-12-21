"""Modern fiction, loaded from backend/books/<slug>/. Safe to run on every start: it only adds what is missing."""
import json
from pathlib import Path

from .db import db_session

BOOKS = Path(__file__).resolve().parent.parent / "books"
COVERS = {"the-ash-ledger": "#23392f", "the-quiet-between-stations": "#2f3654"}


def seed_novels() -> None:
    with db_session() as conn:
        # Databases made before fiction was added have no column for content notes.
        if "content_note" not in {r["name"] for r in conn.execute("PRAGMA table_info(works)")}:
            conn.execute("ALTER TABLE works ADD COLUMN content_note TEXT")
        conn.execute(
            "INSERT OR IGNORE INTO eras (slug, name, period, description) VALUES (?, ?, ?, ?)",
            ("fiction", "New Fiction", "Today", "Contemporary novels, published here in full."),
        )
        era = conn.execute("SELECT id FROM eras WHERE slug = 'fiction'").fetchone()["id"]
        conn.execute(
            "INSERT OR IGNORE INTO authors (slug, name, lifespan, era_id, tradition, biography, initials) VALUES (?, ?, ?, ?, ?, ?, ?)",
            ("ghost-writer", "A Ghost Writer", "Writing today", era, "Contemporary fiction", "Writes novels and prefers to stay behind the mask.", "GW"),
        )
        author = conn.execute("SELECT id FROM authors WHERE slug = 'ghost-writer'").fetchone()["id"]

        for meta in sorted(BOOKS.glob("*/book.json")):
            book = json.loads(meta.read_text(encoding="utf-8"))
            if conn.execute("SELECT 1 FROM works WHERE slug = ?", (book["slug"],)).fetchone():
                continue
            chapters = [(c, meta.parent / f"{c['n']:02d}.md") for c in book["chapters"]]
            chapters = [(c, f.read_text(encoding="utf-8").replace("\r\n", "\n").strip()) for c, f in chapters if f.exists()]
            work_id = conn.execute(
                """
                INSERT INTO works (
                    slug, title, author_id, era_id, work_type, sermon_visibility, scripture_refs, topics, synopsis,
                    edition_name, is_free, price_cents, is_featured, is_unseen, published_year, cover_accent, content_note
                ) VALUES (?, ?, ?, ?, 'Novel', 'Public', '', ?, ?, 'Complete online edition', 1, 0, 0, 0, '2026', ?, ?)
                """,
                (book["slug"], book["title"], author, era, book["genre"].replace(" \u00b7 ", ", "), "\n\n".join(book["blurb"]),
                 COVERS.get(book["slug"], "#3b2f2f"), book.get("note")),
            ).lastrowid
            conn.executemany(
                "INSERT INTO chapters (work_id, chapter_number, title, scripture_anchor, content) VALUES (?, ?, ?, ?, ?)",
                [(work_id, i, c["title"], c.get("pov"), text) for i, (c, text) in enumerate(chapters, start=1)],
            )
            # The full text is left out of search: "prayer" should find Augustine, not a line of dialogue.
            conn.execute(
                "INSERT INTO works_fts (work_id, title, author_name, scripture_refs, topics, synopsis, body_text) VALUES (?, ?, ?, '', ?, ?, '')",
                (work_id, book["title"], "A Ghost Writer", book["genre"], " ".join(book["blurb"])),
            )
