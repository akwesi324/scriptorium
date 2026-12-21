import os
import sqlite3
import tempfile
from contextlib import contextmanager

# On a host with no lasting disk (Vercel), the catalogue is rebuilt on start and accounts are switched off,
# because anything a reader saved on the server would be lost. Readers' shelves live in their browser instead.
HOSTED = os.environ.get("SCRIPTORIUM_HOSTED") == "1"
DB_PATH = os.environ.get(
    "SCRIPTORIUM_DB",
    os.path.join(tempfile.gettempdir(), "scriptorium.db") if HOSTED
    else os.path.join(os.path.dirname(os.path.dirname(__file__)), "scriptorium.db"),
)


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


@contextmanager
def db_session():
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with db_session() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS eras (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                slug TEXT UNIQUE NOT NULL,
                name TEXT NOT NULL,
                period TEXT NOT NULL,
                description TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS authors (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                slug TEXT UNIQUE NOT NULL,
                name TEXT NOT NULL,
                lifespan TEXT NOT NULL,
                era_id INTEGER NOT NULL REFERENCES eras(id),
                tradition TEXT NOT NULL,
                biography TEXT NOT NULL,
                initials TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS works (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                slug TEXT UNIQUE NOT NULL,
                title TEXT NOT NULL,
                author_id INTEGER NOT NULL REFERENCES authors(id),
                era_id INTEGER NOT NULL REFERENCES eras(id),
                work_type TEXT NOT NULL, -- 'Book', 'Sermon', 'Letter', 'Manuscript'
                sermon_visibility TEXT NOT NULL DEFAULT 'Public', -- 'Public' | 'Private'
                scripture_refs TEXT NOT NULL,
                topics TEXT NOT NULL,
                synopsis TEXT NOT NULL,
                edition_name TEXT NOT NULL,
                is_free INTEGER NOT NULL DEFAULT 1,
                price_cents INTEGER NOT NULL DEFAULT 0,
                is_featured INTEGER NOT NULL DEFAULT 0,
                is_unseen INTEGER NOT NULL DEFAULT 0,
                translator_notes TEXT,
                manuscript_source TEXT,
                published_year TEXT NOT NULL,
                cover_accent TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS chapters (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                work_id INTEGER NOT NULL REFERENCES works(id) ON DELETE CASCADE,
                chapter_number INTEGER NOT NULL,
                title TEXT NOT NULL,
                scripture_anchor TEXT,
                content TEXT NOT NULL
            );

            CREATE VIRTUAL TABLE IF NOT EXISTS works_fts USING fts5(
                work_id UNINDEXED,
                title,
                author_name,
                scripture_refs,
                topics,
                synopsis,
                body_text
            );

            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT UNIQUE NOT NULL,
                full_name TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS library_items (
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                work_id INTEGER NOT NULL REFERENCES works(id) ON DELETE CASCADE,
                acquired_via TEXT NOT NULL, -- 'free' | 'purchased'
                acquired_at TEXT NOT NULL,
                PRIMARY KEY (user_id, work_id)
            );

            CREATE TABLE IF NOT EXISTS cart_items (
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                work_id INTEGER NOT NULL REFERENCES works(id) ON DELETE CASCADE,
                added_at TEXT NOT NULL,
                PRIMARY KEY (user_id, work_id)
            );

            CREATE TABLE IF NOT EXISTS wishlist_items (
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                work_id INTEGER NOT NULL REFERENCES works(id) ON DELETE CASCADE,
                added_at TEXT NOT NULL,
                PRIMARY KEY (user_id, work_id)
            );

            CREATE TABLE IF NOT EXISTS reading_progress (
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                work_id INTEGER NOT NULL REFERENCES works(id) ON DELETE CASCADE,
                chapter_number INTEGER NOT NULL DEFAULT 1,
                scroll_pct REAL NOT NULL DEFAULT 0.0,
                updated_at TEXT NOT NULL,
                PRIMARY KEY (user_id, work_id)
            );

            CREATE TABLE IF NOT EXISTS study_notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                work_id INTEGER NOT NULL REFERENCES works(id) ON DELETE CASCADE,
                chapter_number INTEGER NOT NULL,
                highlight_quote TEXT NOT NULL,
                note_text TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )
