from contextlib import asynccontextmanager
from datetime import datetime, timezone
import secrets
from typing import Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .db import HOSTED, db_session, init_db
from .exporters import generate_epub_bytes, generate_pdf_bytes
from .novels import seed_novels
from .seed import hash_password, seed_database


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    seed_database()
    seed_novels()
    yield


app = FastAPI(
    title="Scriptorium — Puritan & Patristic Digital Library & Bookstore API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Auth & Session Helpers
# ---------------------------------------------------------------------------
def get_optional_user(authorization: Optional[str] = Header(default=None)):
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization[7:].strip()
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT u.id, u.email, u.full_name, u.created_at
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token = ?
            """,
            (token,),
        ).fetchone()
        return dict(row) if row else None


def require_user(user=Depends(get_optional_user)):
    if HOSTED:
        raise HTTPException(status_code=404, detail="Accounts are not available on this site.")
    if not user:
        raise HTTPException(status_code=401, detail="Sign in required for online library sync.")
    return user


def _work_select_sql() -> str:
    return """
        SELECT w.*, a.name AS author_name, a.slug AS author_slug, a.lifespan,
               e.name AS era_name, e.slug AS era_slug
        FROM works w
        JOIN authors a ON a.id = w.author_id
        JOIN eras e ON e.id = w.era_id
    """


def _format_work(row, owned_ids: set[int]) -> dict:
    d = dict(row)
    d["isFree"] = bool(d.pop("is_free"))
    d["priceCents"] = d.pop("price_cents")
    d["priceDisplay"] = "Free" if d["isFree"] else f"${d['priceCents'] / 100:.2f}"
    d["isFeatured"] = bool(d.pop("is_featured"))
    d["isUnseen"] = bool(d.pop("is_unseen"))
    d["sermonVisibility"] = d.pop("sermon_visibility", "Public")
    d["inLibrary"] = d["id"] in owned_ids
    d["formats"] = ["Online Reader"] if d["work_type"] == "Novel" else ["Online Reader", "PDF", "EPUB"]
    if HOSTED:
        d["manuscript_source"] = None
    return d


def _owned_work_ids(conn, user) -> set[int]:
    if not user:
        return set()
    rows = conn.execute("SELECT work_id FROM library_items WHERE user_id = ?", (user["id"],)).fetchall()
    return {r["work_id"] for r in rows}


# ---------------------------------------------------------------------------
# DTOs
# ---------------------------------------------------------------------------
def accounts_enabled():
    if HOSTED:
        raise HTTPException(status_code=404, detail="Accounts are not available on this site.")


class RegisterDto(BaseModel):
    email: str
    full_name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=4, max_length=120)


class LoginDto(BaseModel):
    email: str
    password: str


class ProgressDto(BaseModel):
    chapter_number: int = Field(ge=1)
    scroll_pct: float = Field(ge=0.0, le=100.0, default=0.0)


class NoteDto(BaseModel):
    chapter_number: int = Field(ge=1)
    highlight_quote: str = Field(min_length=1, max_length=1000)
    note_text: str = Field(min_length=1, max_length=2000)


# ---------------------------------------------------------------------------
# Health & Auth Endpoints
# ---------------------------------------------------------------------------
@app.get("/health")
def health():
    return {"status": "ok", "service": "scriptorium", "mode": "online-only"}


@app.get("/api/config")
def config():
    return {"accounts": not HOSTED}


@app.post("/api/auth/register", dependencies=[Depends(accounts_enabled)])
def register(dto: RegisterDto):
    email = dto.email.strip().lower()
    now = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        if conn.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
            raise HTTPException(status_code=409, detail="An account with that email already exists.")
        cur = conn.execute(
            "INSERT INTO users (email, full_name, password_hash, created_at) VALUES (?, ?, ?, ?)",
            (email, dto.full_name.strip(), hash_password(dto.password), now),
        )
        uid = cur.lastrowid
        token = secrets.token_urlsafe(32)
        conn.execute("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)", (token, uid, now))
        return {
            "token": token,
            "user": {"id": uid, "email": email, "full_name": dto.full_name.strip()},
        }


@app.post("/api/auth/login", dependencies=[Depends(accounts_enabled)])
def login(dto: LoginDto):
    email = dto.email.strip().lower()
    now = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        u = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if not u or u["password_hash"] != hash_password(dto.password):
            raise HTTPException(status_code=401, detail="Invalid email or password.")
        token = secrets.token_urlsafe(32)
        conn.execute("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)", (token, u["id"], now))
        return {
            "token": token,
            "user": {"id": u["id"], "email": u["email"], "full_name": u["full_name"]},
        }


@app.get("/api/auth/me")
def me(user=Depends(require_user)):
    return user


# ---------------------------------------------------------------------------
# Storefront, Eras, Authors, Works & Search
# ---------------------------------------------------------------------------
@app.get("/api/storefront")
def storefront(user=Depends(get_optional_user)):
    with db_session() as conn:
        owned = _owned_work_ids(conn, user)
        all_works = [_format_work(r, owned) for r in conn.execute(_work_select_sql() + " ORDER BY w.id DESC").fetchall()]
        return {
            "shelves": [
                {
                    "id": "featured",
                    "title": "Featured Critical & Classic Editions",
                    "subtitle": "Curated theological works from the Early Church and Puritan masters",
                    "works": [w for w in all_works if w["isFeatured"]],
                },
                {
                    "id": "unseen",
                    "title": "Unseen & Newly Digitized Works",
                    "subtitle": "Rare manuscripts and fresh translations with apparatus notes",
                    "works": [w for w in all_works if w["isUnseen"]],
                },
                {
                    "id": "patristic",
                    "title": "Nicene & Post-Nicene Fathers",
                    "subtitle": "Foundational Greek & Latin patristic theology (100–451 AD)",
                    "works": [w for w in all_works if w["era_slug"] == "patristic"],
                },
                {
                    "id": "puritan",
                    "title": "Puritan & Covenanter Classics",
                    "subtitle": "Books, treatises, letters, and sermons from Oxford, Cambridge & Scotland",
                    "works": [w for w in all_works if w["era_slug"] in ("puritan", "scottish")],
                },
                {
                    "id": "fiction",
                    "title": "New Fiction",
                    "subtitle": "Contemporary novels, published here in full",
                    "works": [w for w in all_works if w["era_slug"] == "fiction"],
                },
            ]
        }


@app.get("/api/eras")
def get_eras():
    with db_session() as conn:
        return [dict(r) for r in conn.execute("SELECT * FROM eras ORDER BY id").fetchall()]


@app.get("/api/authors")
def get_authors(era: Optional[str] = None):
    with db_session() as conn:
        sql = """
            SELECT a.*, e.name AS era_name, e.slug AS era_slug,
                   (SELECT COUNT(*) FROM works w WHERE w.author_id = a.id) AS work_count
            FROM authors a
            JOIN eras e ON e.id = a.era_id
        """
        params = []
        if era:
            sql += " WHERE e.slug = ?"
            params.append(era)
        sql += " ORDER BY a.name"
        return [dict(r) for r in conn.execute(sql, params).fetchall() if r["work_count"]]


@app.get("/api/authors/{slug}")
def get_author_detail(slug: str, work_type: Optional[str] = None, user=Depends(get_optional_user)):
    with db_session() as conn:
        author = conn.execute(
            """
            SELECT a.*, e.name AS era_name, e.slug AS era_slug
            FROM authors a JOIN eras e ON e.id = a.era_id
            WHERE a.slug = ?
            """,
            (slug,),
        ).fetchone()
        if not author:
            raise HTTPException(status_code=404, detail="Author not found.")
        owned = _owned_work_ids(conn, user)
        sql = _work_select_sql() + " WHERE a.slug = ?"
        params = [slug]
        if work_type:
            sql += " AND LOWER(w.work_type) = LOWER(?)"
            params.append(work_type)
        sql += " ORDER BY w.title"
        works = [_format_work(r, owned) for r in conn.execute(sql, params).fetchall()]
        return {"author": dict(author), "works": works}


@app.get("/api/works")
def list_works(
    era: Optional[str] = None,
    work_type: Optional[str] = None,
    unseen: Optional[bool] = None,
    free_only: Optional[bool] = None,
    user=Depends(get_optional_user),
):
    with db_session() as conn:
        owned = _owned_work_ids(conn, user)
        sql = _work_select_sql() + " WHERE 1=1"
        params = []
        if era:
            sql += " AND e.slug = ?"
            params.append(era)
        if work_type:
            sql += " AND LOWER(w.work_type) = LOWER(?)"
            params.append(work_type)
        if unseen:
            sql += " AND w.is_unseen = 1"
        if free_only:
            sql += " AND w.is_free = 1"
        sql += " ORDER BY w.title"
        return [_format_work(r, owned) for r in conn.execute(sql, params).fetchall()]


@app.get("/api/works/{work_id}")
def get_work_detail(work_id: int, text: bool = True, user=Depends(get_optional_user)):
    with db_session() as conn:
        row = conn.execute(_work_select_sql() + " WHERE w.id = ?", (work_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Work not found.")
        owned = _owned_work_ids(conn, user)
        work = _format_work(row, owned)
        chapters = [
            dict(c)
            for c in conn.execute(
                "SELECT id, chapter_number, title, scripture_anchor, content FROM chapters WHERE work_id = ? ORDER BY chapter_number",
                (work_id,),
            ).fetchall()
        ]
        # Free works or owned works return full chapters; paid unowned works return TOC + sample chapter 1
        can_read_full = work["isFree"] or work["inLibrary"]
        toc = [{"chapter_number": c["chapter_number"], "title": c["title"], "scripture_anchor": c["scripture_anchor"]} for c in chapters]
        visible_chapters = chapters if can_read_full else chapters[:1]
        if not text:  # A novel runs to about a megabyte, so callers can ask for the contents page alone.
            visible_chapters = [{**c, "content": ""} for c in visible_chapters]
        return {"work": work, "canReadFull": can_read_full, "toc": toc, "chapters": visible_chapters}


@app.get("/api/works/{work_id}/chapters/{number}")
def get_chapter(work_id: int, number: int, user=Depends(get_optional_user)):
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT c.id, c.chapter_number, c.title, c.scripture_anchor, c.content, w.is_free
            FROM chapters c JOIN works w ON w.id = c.work_id
            WHERE c.work_id = ? AND c.chapter_number = ?
            """,
            (work_id, number),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Chapter not found.")
        if not row["is_free"] and number != 1 and work_id not in _owned_work_ids(conn, user):
            raise HTTPException(status_code=403, detail="This part belongs to the full edition.")
        chapter = dict(row)
        chapter.pop("is_free")
        return chapter


@app.get("/api/search")
def search_works(q: str = Query(default="", min_length=1), user=Depends(get_optional_user)):
    term = q.strip()
    with db_session() as conn:
        owned = _owned_work_ids(conn, user)
        # Use LIKE across FTS/fields so queries like "Romans 8" match seamlessly
        like = f"%{term}%"
        rows = conn.execute(
            _work_select_sql()
            + """
            WHERE w.id IN (
                SELECT work_id FROM works_fts
                WHERE title LIKE ? OR author_name LIKE ? OR scripture_refs LIKE ?
                   OR topics LIKE ? OR synopsis LIKE ? OR body_text LIKE ?
            )
            ORDER BY w.is_featured DESC, w.title
            """,
            (like, like, like, like, like, like),
        ).fetchall()
        return {"query": term, "total": len(rows), "results": [_format_work(r, owned) for r in rows]}


# ---------------------------------------------------------------------------
# PDF & EPUB Downloads (for Foxit, Adobe, Aquile Reader, Lithium)
# ---------------------------------------------------------------------------
@app.get("/api/works/{work_id}/download")
def download_work(work_id: int, format: str = Query(default="pdf", pattern="^(pdf|epub)$"), user=Depends(get_optional_user)):
    with db_session() as conn:
        row = conn.execute(_work_select_sql() + " WHERE w.id = ?", (work_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Work not found.")
        if row["work_type"] == "Novel":
            raise HTTPException(status_code=403, detail="This novel can be read online only.")
        if not row["is_free"] and work_id not in _owned_work_ids(conn, user):
            raise HTTPException(status_code=403, detail="Buy this edition to download it. The first chapter is free to read online.")
        chapters = [
            dict(c)
            for c in conn.execute(
                "SELECT chapter_number, title, scripture_anchor, content FROM chapters WHERE work_id = ? ORDER BY chapter_number",
                (work_id,),
            ).fetchall()
        ]
        work = dict(row)
        slug = work["slug"]
        if format == "pdf":
            data = generate_pdf_bytes(work, chapters)
            return Response(
                content=data,
                media_type="application/pdf",
                headers={"Content-Disposition": f'attachment; filename="{slug}.pdf"'},
            )
        data = generate_epub_bytes(work, chapters)
        return Response(
            content=data,
            media_type="application/epub+zip",
            headers={"Content-Disposition": f'attachment; filename="{slug}.epub"'},
        )


# ---------------------------------------------------------------------------
# Cart, Checkout, Wishlist & My Library
# ---------------------------------------------------------------------------
@app.get("/api/library")
def get_library(user=Depends(require_user)):
    with db_session() as conn:
        owned = _owned_work_ids(conn, user)
        rows = conn.execute(
            _work_select_sql()
            + """
            JOIN library_items li ON li.work_id = w.id
            WHERE li.user_id = ?
            ORDER BY li.acquired_at DESC
            """,
            (user["id"],),
        ).fetchall()
        return [_format_work(r, owned) for r in rows]


@app.post("/api/library/{work_id}/claim")
def claim_free_work(work_id: int, user=Depends(require_user)):
    now = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        w = conn.execute("SELECT id, is_free FROM works WHERE id = ?", (work_id,)).fetchone()
        if not w:
            raise HTTPException(status_code=404, detail="Work not found.")
        if not w["is_free"]:
            raise HTTPException(status_code=400, detail="Paid edition must be purchased via checkout.")
        conn.execute(
            "INSERT OR IGNORE INTO library_items (user_id, work_id, acquired_via, acquired_at) VALUES (?, ?, 'free', ?)",
            (user["id"], work_id, now),
        )
        return {"claimed": True, "work_id": work_id}


@app.get("/api/cart")
def get_cart(user=Depends(require_user)):
    with db_session() as conn:
        owned = _owned_work_ids(conn, user)
        rows = conn.execute(
            _work_select_sql()
            + """
            JOIN cart_items ci ON ci.work_id = w.id
            WHERE ci.user_id = ?
            ORDER BY ci.added_at DESC
            """,
            (user["id"],),
        ).fetchall()
        items = [_format_work(r, owned) for r in rows]
        total_cents = sum(i["priceCents"] for i in items)
        return {"items": items, "totalCents": total_cents, "totalDisplay": f"${total_cents / 100:.2f}"}


@app.post("/api/cart/{work_id}")
def add_to_cart(work_id: int, user=Depends(require_user)):
    now = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        if not conn.execute("SELECT 1 FROM works WHERE id = ?", (work_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Work not found.")
        conn.execute(
            "INSERT OR IGNORE INTO cart_items (user_id, work_id, added_at) VALUES (?, ?, ?)",
            (user["id"], work_id, now),
        )
        return {"added": True}


@app.delete("/api/cart/{work_id}")
def remove_from_cart(work_id: int, user=Depends(require_user)):
    with db_session() as conn:
        conn.execute("DELETE FROM cart_items WHERE user_id = ? AND work_id = ?", (user["id"], work_id))
        return {"removed": True}


@app.post("/api/checkout")
def checkout(user=Depends(require_user)):
    now = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        items = conn.execute(
            "SELECT w.id, w.is_free FROM cart_items ci JOIN works w ON w.id = ci.work_id WHERE ci.user_id = ?",
            (user["id"],),
        ).fetchall()
        if not items:
            raise HTTPException(status_code=400, detail="Your cart is empty.")
        for it in items:
            via = "free" if it["is_free"] else "purchased"
            conn.execute(
                "INSERT OR IGNORE INTO library_items (user_id, work_id, acquired_via, acquired_at) VALUES (?, ?, ?, ?)",
                (user["id"], it["id"], via, now),
            )
        conn.execute("DELETE FROM cart_items WHERE user_id = ?", (user["id"],))
        return {"checkedOutCount": len(items), "message": "Added to My Library"}


@app.get("/api/wishlist")
def get_wishlist(user=Depends(require_user)):
    with db_session() as conn:
        owned = _owned_work_ids(conn, user)
        rows = conn.execute(
            _work_select_sql()
            + """
            JOIN wishlist_items wi ON wi.work_id = w.id
            WHERE wi.user_id = ?
            ORDER BY wi.added_at DESC
            """,
            (user["id"],),
        ).fetchall()
        return [_format_work(r, owned) for r in rows]


@app.post("/api/wishlist/{work_id}")
def add_to_wishlist(work_id: int, user=Depends(require_user)):
    now = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        conn.execute(
            "INSERT OR IGNORE INTO wishlist_items (user_id, work_id, added_at) VALUES (?, ?, ?)",
            (user["id"], work_id, now),
        )
        return {"saved": True}


@app.delete("/api/wishlist/{work_id}")
def remove_from_wishlist(work_id: int, user=Depends(require_user)):
    with db_session() as conn:
        conn.execute("DELETE FROM wishlist_items WHERE user_id = ? AND work_id = ?", (user["id"], work_id))
        return {"removed": True}


# ---------------------------------------------------------------------------
# Online Reader Cloud-Synced Progress & Highlights/Notes
# ---------------------------------------------------------------------------
@app.get("/api/reader/{work_id}/progress")
def get_progress(work_id: int, user=Depends(require_user)):
    with db_session() as conn:
        row = conn.execute(
            "SELECT chapter_number, scroll_pct, updated_at FROM reading_progress WHERE user_id = ? AND work_id = ?",
            (user["id"], work_id),
        ).fetchone()
        return dict(row) if row else {"chapter_number": 1, "scroll_pct": 0.0, "updated_at": None}


@app.put("/api/reader/{work_id}/progress")
def save_progress(work_id: int, dto: ProgressDto, user=Depends(require_user)):
    now = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO reading_progress (user_id, work_id, chapter_number, scroll_pct, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(user_id, work_id) DO UPDATE SET
                chapter_number = excluded.chapter_number,
                scroll_pct = excluded.scroll_pct,
                updated_at = excluded.updated_at
            """,
            (user["id"], work_id, dto.chapter_number, dto.scroll_pct, now),
        )
        return {"chapter_number": dto.chapter_number, "scroll_pct": dto.scroll_pct, "updated_at": now}


@app.get("/api/reader/{work_id}/notes")
def get_notes(work_id: int, user=Depends(require_user)):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT id, chapter_number, highlight_quote, note_text, created_at FROM study_notes WHERE user_id = ? AND work_id = ? ORDER BY id DESC",
            (user["id"], work_id),
        ).fetchall()
        return [dict(r) for r in rows]


@app.post("/api/reader/{work_id}/notes")
def add_note(work_id: int, dto: NoteDto, user=Depends(require_user)):
    now = datetime.now(timezone.utc).isoformat()
    with db_session() as conn:
        cur = conn.execute(
            "INSERT INTO study_notes (user_id, work_id, chapter_number, highlight_quote, note_text, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (user["id"], work_id, dto.chapter_number, dto.highlight_quote.strip(), dto.note_text.strip(), now),
        )
        return {
            "id": cur.lastrowid,
            "chapter_number": dto.chapter_number,
            "highlight_quote": dto.highlight_quote.strip(),
            "note_text": dto.note_text.strip(),
            "created_at": now,
        }


@app.delete("/api/reader/{work_id}/notes/{note_id}")
def delete_note(work_id: int, note_id: int, user=Depends(require_user)):
    with db_session() as conn:
        conn.execute(
            "DELETE FROM study_notes WHERE id = ? AND user_id = ? AND work_id = ?",
            (note_id, user["id"], work_id),
        )
        return {"deleted": True}
