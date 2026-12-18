"""Server rules (roadmap Stage 3, Part A): auto-delete, limits per IP, the job queue."""

import asyncio
import os
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import jobs, limits, main
from app.config import settings
from app.errors import ToolError
from app.registry import TOOLS, Job, Opt, ServerTool


async def _write(job: Job) -> Path:
    out = job.out("txt")
    out.write_text("result", encoding="utf-8")
    return out


@pytest.fixture
def rules(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "tmp_root", tmp_path / "jobs")
    monkeypatch.setattr(settings, "rate_limit", "1000/minute")
    monkeypatch.setitem(TOOLS, "echo", ServerTool("echo", frozenset({"txt"}), _write, (), {"n": Opt("int", 1)}, assets=True))
    return settings.tmp_root


def post(c, files=None):
    return c.post("/api/convert/echo", files=files or {"file": ("a.txt", b"hello")})


def folders(root: Path) -> list[Path]:
    return list(root.iterdir()) if root.exists() else []


# --- A1. Auto-delete -------------------------------------------------------------------------


def test_a_result_nobody_collects_is_deleted_after_the_configured_minutes(rules, monkeypatch):
    """The visitor never downloads the result: the job's files still go when the time is up."""
    monkeypatch.setattr(settings, "delete_after_min", 3)  # the configured value...
    monkeypatch.setattr(jobs, "MINUTE", 0.5)  # ...on a fast clock: 3 "minutes" = 1.5 s
    monkeypatch.setattr(jobs, "SWEEP_EVERY_S", 3600)  # only the job's own timer can delete it
    monkeypatch.setattr(main, "remove", lambda d: None)  # the download never completes
    with TestClient(main.app) as c:
        assert post(c).status_code == 200
        [job] = folders(rules)
        assert (job / "input.txt").exists() and (job / "output.txt").exists()
        time.sleep(1.0)
        assert job.exists(), "deleted too early"
        deadline = time.time() + 5
        while job.exists() and time.time() < deadline:
            time.sleep(0.1)
        assert not job.exists()
        assert folders(rules) == []


def test_a_collected_result_is_deleted_at_once(rules):
    with TestClient(main.app) as c:
        assert post(c).text == "result"
        assert folders(rules) == []


def test_the_sweeper_uses_the_configured_minutes_and_skips_running_jobs(rules, monkeypatch):
    monkeypatch.setattr(settings, "delete_after_min", 10)
    running = jobs.new_job_dir()
    done = jobs.new_job_dir()
    jobs.finished(done)  # no event loop here: only the sweeper can delete it
    os.utime(running, (0, 0))  # a long job: old, but still running
    now = time.time()
    assert jobs.sweep(now=now + 10 * 60 - 5) == 0
    assert jobs.sweep(now=now + 10 * 60 + 5) == 1
    assert folders(rules) == [running]
    jobs.finished(running)
    assert jobs.sweep(now=time.time() + 10 * 60 + 5) == 1
    assert folders(rules) == []
    assert jobs.last_cleanup["removed"] == 1 and jobs.last_cleanup["at"] > 0


def test_the_minutes_can_be_changed_at_run_time(rules):
    assert jobs.delete_after_s() == settings.delete_after_min * 60
    limits.save({"delete_after_min": 7})
    assert jobs.delete_after_s() == 7 * 60
    with pytest.raises(ValueError):
        limits.save({"delete_after_min": 0})


def test_leftovers_are_deleted_when_the_server_starts(rules):
    rules.mkdir(parents=True)
    (rules / "from-before-a-restart").mkdir()
    (rules / "from-before-a-restart" / "output.pdf").write_bytes(b"%PDF")
    with TestClient(main.app):
        assert folders(rules) == []


def test_failed_and_crashed_jobs_leave_nothing(rules, monkeypatch, caplog):
    async def crash(job: Job) -> Path:
        (job.dir / "half.txt").write_text("x")
        raise RuntimeError("could quote /work/secret-contract.pdf")

    monkeypatch.setitem(TOOLS, "crash", ServerTool("crash", frozenset({"txt"}), crash))
    with TestClient(main.app) as c:
        r = c.post("/api/convert/crash", files={"file": ("عقد سري.txt", b"x")})
    assert (r.status_code, r.json()) == (500, {"code": "unknown"})
    assert folders(rules) == []
    assert "secret" not in caplog.text and "عقد" not in caplog.text and "RuntimeError" in caplog.text


# --- A2. Limits ------------------------------------------------------------------------------


def test_the_daily_limit_is_per_ip_address(rules, monkeypatch):
    monkeypatch.setattr(settings, "daily_jobs", 2)
    with TestClient(main.app, client=("203.0.113.1", 5000)) as a:
        assert [post(a).status_code for _ in range(2)] == [200, 200]
        r = post(a)
        assert (r.status_code, r.json()) == (429, {"code": "daily-limit"})
    with TestClient(main.app, client=("203.0.113.2", 5000)) as b:
        assert post(b).status_code == 200  # another visitor has their own count
    limits.save({"daily_jobs": 3})  # raised from the dashboard: one more for the first visitor
    with TestClient(main.app, client=("203.0.113.1", 5000)) as a:
        assert [post(a).status_code for _ in range(2)] == [200, 429]


def test_the_daily_count_keeps_no_ip_address(rules, monkeypatch):
    import sqlite3

    from app import store

    with TestClient(main.app, client=("203.0.113.9", 5000)) as c:
        post(c)
    con = sqlite3.connect(store.db_path())
    dump = "\n".join(con.iterdump())
    con.close()
    assert "203.0.113.9" not in dump and "a.txt" not in dump and "hello" not in dump


def test_api_keys_are_not_counted_against_the_daily_limit(rules, monkeypatch):
    from app import keys

    key, line = keys.new("office")
    monkeypatch.setattr(settings, "api_keys", [line])
    monkeypatch.setattr(settings, "daily_jobs", 1)
    with TestClient(main.app) as c:
        assert [c.post("/api/convert/echo", files={"file": ("a.txt", b"x")}, headers={"x-api-key": key}).status_code
                for _ in range(3)] == [200, 200, 200]


def test_files_per_job(rules, monkeypatch):
    monkeypatch.setattr(settings, "max_files", 2)
    with TestClient(main.app) as c:
        two = [("file", ("i.txt", b"x")), ("assets", ("a.css", b"a"))]
        assert post(c, two).status_code == 200
        r = post(c, [*two, ("assets", ("b.css", b"b"))])
        assert (r.status_code, r.json()) == (413, {"code": "too-many-files"})


def test_file_size_limit_follows_the_setting(rules, monkeypatch):
    monkeypatch.setattr(settings, "max_mb", 2)
    limits.save({"max_mb": 1})
    with TestClient(main.app) as c:
        assert post(c, {"file": ("a.txt", b"x" * (1024 * 1024 + 1))}).json() == {"code": "too-big"}
        caps = c.get("/api/capabilities").json()
    assert caps["maxMB"] == 1 and caps["deleteAfterMin"] == settings.delete_after_min
    with pytest.raises(ValueError):
        limits.save({"max_mb": 3})  # never above MAX_MB (the proxy's limit is set from it)


def test_the_job_timeout_caps_every_tool(rules, monkeypatch):
    seen = {}

    async def slow(job: Job) -> Path:
        seen["timeout"] = job.timeout
        await asyncio.sleep(10)
        return job.out("txt")

    monkeypatch.setitem(TOOLS, "slow", ServerTool("slow", frozenset({"txt"}), slow, timeout=600))
    monkeypatch.setattr(settings, "job_timeout_s", 10)
    monkeypatch.setattr(main, "TIMEOUT_GRACE_S", -9.5)  # stop after 0.5 s instead of 10 + 30
    with TestClient(main.app) as c:
        r = c.post("/api/convert/slow", files={"file": ("a.txt", b"x")})
    assert (r.status_code, r.json()) == (504, {"code": "timeout"})
    assert seen["timeout"] == 10
    assert folders(rules) == []
