"""Vercel entry point. Builds the catalogue on a cold start, then hands over to the normal API."""
import os
import sys

os.environ.setdefault("SCRIPTORIUM_HOSTED", "1")
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "backend"))

from app.db import DB_PATH, init_db  # noqa: E402
from app.main import app  # noqa: E402,F401
from app.novels import seed_novels  # noqa: E402
from app.seed import seed_database  # noqa: E402

if not os.path.exists(DB_PATH):
    init_db()
    seed_database()
    seed_novels()
