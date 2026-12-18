"""Anonymous usage statistics (roadmap Stage 3 B4/B6). No personal data and no file names:

- runs: per day, per tool, per source (device = in the visitor's browser, server = here): how many
  worked, how many failed, and the total time (for an average). Device runs are reported by the
  page itself (POST /api/stats/run), only on the server version, with the tool id, ok/failed and
  the time — nothing about the file.
- searches that found no tool: the typed words, lower-cased and cut to 60 characters, counted per
  day, so missing tools can be added. Reported only when the search shows nothing.
- errors: time, tool and the error code (a fixed list), never a message, file or name.

Everything is kept 90 days (errors: the last 2000), then deleted by the sweeper.
"""

import json
import re
import time
from pathlib import Path

from . import store

KEEP_DAYS = 90
KEEP_ERRORS = 2000
# Guards against junk filling the database: per day, at most this many distinct tools / searches.
MAX_TOOLS_PER_DAY = 400
MAX_SEARCHES_PER_DAY = 2000

TOOL_ID = re.compile(r"^[a-z0-9-]{1,60}$")
# Every tool id of the site (kept in step with the web registry by a unit test): the pages may
# only report runs of real tools, so made-up ids can't fill the table.
KNOWN = frozenset(json.loads((Path(__file__).parent / "known_tools.json").read_text(encoding="utf-8")))

SCHEMA = """
CREATE TABLE IF NOT EXISTS runs (day TEXT NOT NULL, tool TEXT NOT NULL, source TEXT NOT NULL,
                                 ok INTEGER NOT NULL DEFAULT 0, fail INTEGER NOT NULL DEFAULT 0,
                                 ms INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, tool, source));
CREATE TABLE IF NOT EXISTS searches (day TEXT NOT NULL, q TEXT NOT NULL, n INTEGER NOT NULL,
                                     PRIMARY KEY (day, q));
CREATE TABLE IF NOT EXISTS errors (id INTEGER PRIMARY KEY, at REAL NOT NULL, tool TEXT NOT NULL,
                                   code TEXT NOT NULL);
"""
store.register_schema(SCHEMA)


def record_run(tool: str, source: str, ok: bool, ms: float) -> None:
    """Device runs (reported by pages) only for known tools; server runs always count."""
    if not TOOL_ID.match(tool) or source not in ("device", "server"):
        return
    if source == "device" and tool not in KNOWN:
        return
    ms = int(max(0, min(ms, 3_600_000)))
    today = store.day()
    with store.connect() as con:
        known = con.execute("SELECT 1 FROM runs WHERE day = ? AND tool = ? AND source = ?", (today, tool, source)).fetchone()
        if (source == "device" and not known
                and con.execute("SELECT COUNT(*) FROM runs WHERE day = ? AND source = 'device'", (today,)).fetchone()[0]
                >= MAX_TOOLS_PER_DAY):
            return
        con.execute(
            "INSERT INTO runs (day, tool, source, ok, fail, ms) VALUES (?, ?, ?, ?, ?, ?) "
            "ON CONFLICT(day, tool, source) DO UPDATE SET ok = ok + excluded.ok, fail = fail + excluded.fail, "
            "ms = ms + excluded.ms",
            (today, tool, source, int(ok), int(not ok), ms),
        )


def clean_query(q: str) -> str:
    q = re.sub(r"\s+", " ", q).strip().lower()
    return q[:60]


def record_search(q: str) -> None:
    q = clean_query(q)
    if len(q) < 2:
        return
    today = store.day()
    with store.connect() as con:
        known = con.execute("SELECT 1 FROM searches WHERE day = ? AND q = ?", (today, q)).fetchone()
        if not known and con.execute("SELECT COUNT(*) FROM searches WHERE day = ?", (today,)).fetchone()[0] >= MAX_SEARCHES_PER_DAY:
            return
        con.execute("INSERT INTO searches (day, q, n) VALUES (?, ?, 1) ON CONFLICT(day, q) DO UPDATE SET n = n + 1",
                    (today, q))


def record_error(tool: str, code: str) -> None:
    if not TOOL_ID.match(tool):
        return
    with store.connect() as con:
        con.execute("INSERT INTO errors (at, tool, code) VALUES (?, ?, ?)", (time.time(), tool, code))


def prune() -> None:
    oldest = store.day(time.time() - KEEP_DAYS * 86400)
    with store.connect() as con:
        con.execute("DELETE FROM runs WHERE day < ?", (oldest,))
        con.execute("DELETE FROM searches WHERE day < ?", (oldest,))
        con.execute("DELETE FROM errors WHERE at < ?", (time.time() - KEEP_DAYS * 86400,))
        con.execute("DELETE FROM errors WHERE id NOT IN (SELECT id FROM errors ORDER BY id DESC LIMIT ?)", (KEEP_ERRORS,))


def summary(days: int) -> dict:
    days = max(1, min(days, KEEP_DAYS))
    since = store.day(time.time() - (days - 1) * 86400)
    with store.connect() as con:
        per_day = con.execute(
            "SELECT day, source, SUM(ok), SUM(fail) FROM runs WHERE day >= ? GROUP BY day, source ORDER BY day", (since,)
        ).fetchall()
        per_tool = con.execute(
            "SELECT tool, source, SUM(ok), SUM(fail), SUM(ms) FROM runs WHERE day >= ? GROUP BY tool, source", (since,)
        ).fetchall()
        searches = con.execute(
            "SELECT q, SUM(n) AS total FROM searches WHERE day >= ? GROUP BY q ORDER BY total DESC, q LIMIT 30", (since,)
        ).fetchall()
    days_out: dict[str, dict] = {}
    for day, source, ok, fail in per_day:
        d = days_out.setdefault(day, {"day": day, "device": 0, "server": 0, "ok": 0, "fail": 0})
        d[source] += ok + fail
        d["ok"] += ok
        d["fail"] += fail
    tools: dict[str, dict] = {}
    for tool, source, ok, fail, ms in per_tool:
        t = tools.setdefault(tool, {"tool": tool, "runs": 0, "ok": 0, "fail": 0, "ms": 0, "device": 0, "server": 0})
        t["runs"] += ok + fail
        t["ok"] += ok
        t["fail"] += fail
        t["ms"] += ms
        t[source] += ok + fail
    for t in tools.values():
        t["avgMs"] = round(t.pop("ms") / t["runs"]) if t["runs"] else 0
    return {
        "days": days,
        "perDay": list(days_out.values()),
        "perTool": sorted(tools.values(), key=lambda t: (-t["runs"], t["tool"])),
        "searches": [{"q": q, "n": n} for q, n in searches],
    }


def recent_errors(limit: int = 200) -> list[dict]:
    with store.connect() as con:
        rows = con.execute("SELECT at, tool, code FROM errors ORDER BY id DESC LIMIT ?", (max(1, min(limit, 1000)),)).fetchall()
    return [{"at": at, "tool": tool, "code": code} for at, tool, code in rows]
