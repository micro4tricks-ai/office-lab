"""Small SQLite store on the data volume: settings changed at run time and the daily counters.

Nothing here can identify a file: no names, no contents, no sizes per visitor. IP addresses are
kept only as a keyed hash (HMAC with a secret made on first start), and only for today and yesterday.
"""

import hashlib
import hmac
import json
import secrets
import sqlite3
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Any

from .config import settings

SCHEMA = """
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ip_day (day TEXT NOT NULL, ip TEXT NOT NULL, jobs INTEGER NOT NULL,
                                   PRIMARY KEY (day, ip));
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires REAL NOT NULL);
CREATE TABLE IF NOT EXISTS logins (ip TEXT NOT NULL, at REAL NOT NULL);
"""

_lock = threading.Lock()
_ready: set[Path] = set()
_extra: list[str] = []


def register_schema(sql: str) -> None:
    """Tables of other modules (statistics), created with the rest."""
    _extra.append(sql)
    _ready.clear()


def db_path() -> Path:
    return settings.data_dir / "office-lab.db"


@contextmanager
def connect():
    path = db_path()
    with _lock:
        if path not in _ready:
            path.parent.mkdir(parents=True, exist_ok=True)
        con = sqlite3.connect(path, timeout=10)
        try:
            if path not in _ready:
                con.execute("PRAGMA journal_mode=WAL")
                con.executescript(SCHEMA + "".join(_extra))
                _ready.add(path)
            with con:  # one transaction
                yield con
        finally:
            con.close()


def day(ts: float | None = None) -> str:
    """Today's date in the configured time zone (TZ_OFFSET_HOURS)."""
    return time.strftime("%Y-%m-%d", time.gmtime((ts or time.time()) + settings.tz_offset_h * 3600))


def get(key: str, default: Any = None) -> Any:
    with connect() as con:
        row = con.execute("SELECT value FROM kv WHERE key = ?", (key,)).fetchone()
    return json.loads(row[0]) if row else default


def put(key: str, value: Any) -> None:
    with connect() as con:
        con.execute("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                    (key, json.dumps(value, ensure_ascii=False)))


def _secret() -> bytes:
    s = get("ip_secret")
    if not s:
        s = secrets.token_hex(32)
        put("ip_secret", s)
    return bytes.fromhex(s)


def ip_key(ip: str) -> str:
    return hmac.new(_secret(), ip.encode(), hashlib.sha256).hexdigest()[:32]


def prune() -> None:
    """Daily counters are kept for today and yesterday only."""
    with connect() as con:
        con.execute("DELETE FROM ip_day WHERE day < ?", (day(time.time() - 86400),))


def uncount_job(ip: str) -> None:
    """Gives a job back (it was turned away before running, e.g. the server was busy)."""
    today, key = day(), ip_key(ip)  # before connect(): ip_key reads the store itself (one lock)
    with connect() as con:
        con.execute("UPDATE ip_day SET jobs = jobs - 1 WHERE day = ? AND ip = ? AND jobs > 0", (today, key))


def count_job(ip: str, limit: int) -> bool:
    """Counts one job for this IP today; False (and not counted) when it would pass `limit` (0 = none)."""
    today, key = day(), ip_key(ip)
    with connect() as con:
        con.execute("DELETE FROM ip_day WHERE day < ?", (day(time.time() - 86400),))
        row = con.execute("SELECT jobs FROM ip_day WHERE day = ? AND ip = ?", (today, key)).fetchone()
        used = row[0] if row else 0
        if limit and used >= limit:
            return False
        con.execute("INSERT INTO ip_day (day, ip, jobs) VALUES (?, ?, 1) "
                    "ON CONFLICT(day, ip) DO UPDATE SET jobs = jobs + 1", (today, key))
    return True
