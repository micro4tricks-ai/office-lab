"""Admin dashboard API (roadmap Stage 3 B): login, sessions, protection."""

import pytest
from fastapi.testclient import TestClient

from app import admin, main
from app.config import settings

PASSWORD = "correct horse battery staple"
SITE = {"origin": "http://testserver"}


@pytest.fixture(scope="module")
def password_hash():
    return admin.make_hash(PASSWORD)


@pytest.fixture
def c(password_hash, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "admin_password_hash", password_hash)
    monkeypatch.setattr(settings, "tmp_root", tmp_path / "jobs")
    with TestClient(main.app) as client:
        yield client


def login(c, password=PASSWORD, headers=SITE):
    return c.post("/api/admin/login", json={"password": password}, headers=headers)


def test_without_a_password_hash_the_dashboard_is_off(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "admin_password_hash", "")
    with TestClient(main.app) as c:
        assert login(c).status_code == 404
        assert c.get("/api/admin/check", follow_redirects=False).status_code == 404
        assert c.get("/api/admin/session").json() == {"enabled": False, "loggedIn": False}


def test_admin_is_unreachable_without_login(c):
    r = c.get("/api/admin/check", follow_redirects=False)
    assert (r.status_code, r.headers["location"]) == (302, "/admin/login/")
    assert c.get("/api/admin/session").json() == {"enabled": True, "loggedIn": False}


def test_login_sets_a_secure_http_only_strict_cookie(c):
    r = login(c)
    assert r.status_code == 200
    cookie = r.headers["set-cookie"].lower()
    for part in ("olab_admin=", "httponly", "secure", "samesite=strict", "path=/"):
        assert part in cookie
    c.cookies.set("olab_admin", r.cookies["olab_admin"])
    assert c.get("/api/admin/check").status_code == 204
    assert c.get("/api/admin/session").json()["loggedIn"] is True


def test_the_store_keeps_only_a_hash_of_the_session(c):
    import sqlite3

    from app import store

    token = login(c).cookies["olab_admin"]
    con = sqlite3.connect(store.db_path())
    dump = "\n".join(con.iterdump())
    con.close()
    assert token not in dump and PASSWORD not in dump


def test_wrong_password_and_rate_limit(c, monkeypatch):
    monkeypatch.setattr(settings, "admin_login_tries", 3)
    assert [login(c, "nope").status_code for _ in range(3)] == [401, 401, 401]
    assert login(c, "nope").json() == {"code": "too-many"}
    assert login(c).status_code == 429  # even the right password waits for the window to pass


def test_many_failures_from_elsewhere_slow_down_but_never_lock_the_owner_out(c, monkeypatch):
    from app import admin as adm

    monkeypatch.setattr(settings, "admin_login_tries", 2)
    monkeypatch.setattr(adm, "GLOBAL_DELAY_S", 0.01)
    for i in range(30):  # an attacker spread over many addresses
        adm._record_failure(adm._login_key(f"198.51.100.{i}"))
    assert login(c).status_code == 200  # the right password still works


def test_requests_sent_all_at_once_cannot_pass_the_limit_together(c, monkeypatch):
    """Each attempt is counted before the password is checked."""
    import concurrent.futures

    monkeypatch.setattr(settings, "admin_login_tries", 3)
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        codes = list(pool.map(lambda _: login(c, "nope").status_code, range(8)))
    assert codes.count(401) <= 3 and codes.count(429) >= 5


def test_a_right_password_does_not_use_up_an_attempt(c, monkeypatch):
    monkeypatch.setattr(settings, "admin_login_tries", 2)
    assert [login(c).status_code for _ in range(4)] == [200, 200, 200, 200]
    assert [login(c, "nope").status_code for _ in range(3)] == [401, 401, 429]


def test_one_check_at_a_time_per_address_and_a_fixed_pool(c, monkeypatch):
    from app import admin as adm

    assert adm._pool._max_workers == adm.CHECKS == 2
    key = adm._login_key("testclient")
    adm._checking.add(key)  # a check from this address is still going
    try:
        assert login(c).json() == {"code": "too-many"}
    finally:
        adm._checking.discard(key)
    assert login(c).status_code == 200


def test_ipv6_addresses_count_per_64(c):
    from app import admin as adm

    assert adm._login_key("2001:db8::1") == adm._login_key("2001:db8::ffff:2")
    assert adm._login_key("2001:db8::1") != adm._login_key("2001:db8:0:1::1")


def test_login_needs_a_same_site_origin(c):
    assert login(c, headers={}).status_code == 403
    assert login(c, headers={"origin": "https://evil.example"}).status_code == 403


def test_logout_ends_the_session(c):
    token = login(c).cookies["olab_admin"]
    c.cookies.set("olab_admin", token)
    assert c.post("/api/admin/logout").status_code == 200
    c.cookies.set("olab_admin", token)  # even if the browser kept it
    assert c.get("/api/admin/check", follow_redirects=False).status_code == 302


def test_a_forged_or_expired_cookie_is_refused(c, monkeypatch):
    c.cookies.set("olab_admin", "made-up")
    assert c.get("/api/admin/check", follow_redirects=False).status_code == 302
    from app import store

    c.cookies.set("olab_admin", login(c).cookies["olab_admin"])
    assert c.get("/api/admin/check").status_code == 204
    with store.connect() as con:  # the session's time is up
        con.execute("UPDATE sessions SET expires = 0")
    assert c.get("/api/admin/check", follow_redirects=False).status_code == 302


# --- B2: tools manager (the site config) -----------------------------------------------------

import copy  # noqa: E402
import json  # noqa: E402
from pathlib import Path  # noqa: E402

_BUNDLED_FILE = Path(__file__).parents[2] / "web/src/lib/site-config.json"
# The converter-test container has no web/ folder: these tests run in the main server test run.
BUNDLED = json.loads(_BUNDLED_FILE.read_text(encoding="utf-8")) if _BUNDLED_FILE.exists() else {"tools": []}
needs_bundle = pytest.mark.skipif(not _BUNDLED_FILE.exists(), reason="web/src/lib/site-config.json not here")


def signed_in(c):
    c.cookies.set("olab_admin", login(c).cookies["olab_admin"])
    return c


@needs_bundle
def test_the_bundled_site_config_passes_the_server_checks(c):
    signed_in(c)
    assert c.put("/api/admin/site-config", json=BUNDLED, headers=SITE).status_code == 200
    assert c.get("/api/site-config").json()["config"] == BUNDLED


@needs_bundle
def test_site_config_needs_login_and_origin(c):
    assert c.put("/api/admin/site-config", json=BUNDLED, headers=SITE).status_code == 401
    signed_in(c)
    assert c.put("/api/admin/site-config", json=BUNDLED).status_code == 403  # no Origin
    assert c.get("/api/site-config").json() == {"config": None}  # nothing saved: the site uses its own copy


@needs_bundle
def test_a_disabled_tool_is_gone_from_the_api_too(c, monkeypatch):
    from app import tools as _  # noqa: F401
    from app.registry import TOOLS, ServerTool

    async def echo(job):
        out = job.out("txt")
        out.write_text("ok")
        return out

    monkeypatch.setitem(TOOLS, "repair-pdf", ServerTool("repair-pdf", frozenset({"pdf"}), echo))
    cfg = copy.deepcopy(BUNDLED)
    next(t for t in cfg["tools"] if t["id"] == "repair-pdf")["enabled"] = False
    signed_in(c)
    assert c.put("/api/admin/site-config", json=cfg, headers=SITE).status_code == 200
    r = c.post("/api/convert/repair-pdf", files={"file": ("a.pdf", b"%PDF-1.4")})
    assert (r.status_code, r.json()) == (403, {"code": "disabled"})
    assert "repair-pdf" not in c.get("/api/capabilities").json()["tools"]
    assert c.delete("/api/admin/site-config", headers=SITE).status_code == 200  # back to the bundled copy
    assert c.post("/api/convert/repair-pdf", files={"file": ("a.pdf", b"%PDF-1.4")}).status_code == 200


@needs_bundle
@pytest.mark.parametrize(
    "change",
    [
        lambda cfg: cfg["tools"].append(copy.deepcopy(cfg["tools"][0])),  # duplicate id
        lambda cfg: cfg["tools"][0].update(category="weapons"),
        lambda cfg: cfg["tools"][0].update(id="../etc"),
        lambda cfg: cfg["tools"][0]["ar"].update(name=""),
        lambda cfg: cfg["tools"][0]["en"].update(desc="x" * 601),
        lambda cfg: cfg["banner"].update(link="javascript:alert(1)"),
        lambda cfg: cfg["cta"].update(link="//evil.example"),
        lambda cfg: cfg.update(version=2),
    ],
)
def test_bad_site_configs_are_refused(c, change):
    cfg = copy.deepcopy(BUNDLED)
    change(cfg)
    signed_in(c)
    assert c.put("/api/admin/site-config", json=cfg, headers=SITE).status_code == 422
    assert c.get("/api/site-config").json() == {"config": None}


# --- B3: site settings (limits, auto-delete minutes) -----------------------------------------


def test_settings_need_login(c):
    assert c.get("/api/admin/settings").status_code == 401
    assert c.put("/api/admin/settings", json={"daily_jobs": 5}, headers=SITE).status_code == 401


def test_settings_change_the_limits_at_once(c):
    signed_in(c)
    s = c.get("/api/admin/settings").json()
    assert s["limits"]["delete_after_min"] == settings.delete_after_min
    assert s["bounds"]["max_mb"] == {"min": 1, "max": settings.max_mb}
    r = c.put("/api/admin/settings", json={"delete_after_min": 5, "daily_jobs": 7, "max_files": 3}, headers=SITE)
    assert r.status_code == 200
    caps = c.get("/api/capabilities").json()
    assert (caps["deleteAfterMin"], caps["dailyJobs"], caps["maxFiles"]) == (5, 7, 3)


@pytest.mark.parametrize("body", [{"max_mb": 10_000}, {"delete_after_min": 0}, {"nope": 1}, {"daily_jobs": "9"}, [1]])
def test_bad_settings_are_refused(c, body):
    signed_in(c)
    assert c.put("/api/admin/settings", json=body, headers=SITE).status_code == 422
    assert c.get("/api/admin/settings").json()["limits"] == c.get("/api/admin/settings").json()["defaults"]


# --- B4: statistics ----------------------------------------------------------------------------


def test_statistics_count_runs_without_personal_data(c, monkeypatch):
    import sqlite3

    from app import store
    from app.registry import TOOLS, ServerTool

    async def echo(job):
        out = job.out("txt")
        out.write_text("ok")
        return out

    monkeypatch.setitem(TOOLS, "echo", ServerTool("echo", frozenset({"txt"}), echo))
    assert c.post("/api/convert/echo", files={"file": ("سري-جدا.txt", b"secret")}).status_code == 200
    for ok in (True, True, False):
        assert c.post("/api/stats/run", json={"tool": "compress-pdf", "ok": ok, "ms": 300}).status_code == 204
    assert c.post("/api/stats/search", json={"q": "  Stamp   Maker "}).status_code == 204
    assert c.post("/api/stats/search", json={"q": "stamp maker"}).status_code == 204
    assert c.post("/api/stats/run", json={"tool": "../x", "ok": True, "ms": 1}).status_code == 422
    assert c.post("/api/stats/run", json={"tool": "made-up-tool", "ok": True, "ms": 1}).status_code == 422
    assert c.get("/api/admin/stats").status_code == 401

    signed_in(c)
    s = c.get("/api/admin/stats?days=7").json()
    tools = {t["tool"]: t for t in s["perTool"]}
    assert tools["compress-pdf"] | {} == {"tool": "compress-pdf", "runs": 3, "ok": 2, "fail": 1, "device": 3, "server": 0, "avgMs": 300}
    assert tools["echo"]["server"] == 1 and tools["echo"]["ok"] == 1
    assert s["perDay"][0]["device"] == 3 and s["perDay"][0]["server"] == 1
    assert s["searches"] == [{"q": "stamp maker", "n": 2}]

    con = sqlite3.connect(store.db_path())
    dump = "\n".join(con.iterdump())
    con.close()
    assert "سري" not in dump and "secret" not in dump.replace("ip_secret", "") and "testclient" not in dump


def test_statistics_endpoints_are_rate_limited(c):
    main.limiter.reset()
    codes = [c.post("/api/stats/search", json={"q": f"word {i}"}).status_code for i in range(32)]
    assert codes.count(204) == 30 and codes[-1] == 429


# --- B5: server health -------------------------------------------------------------------------


def test_health_and_clean_now(c):
    from app import jobs

    assert c.get("/api/admin/health").status_code == 401
    signed_in(c)
    running = jobs.new_job_dir()
    (running / "input.pdf").write_bytes(b"x" * 1000)
    left = jobs.new_job_dir()
    (left / "output.pdf").write_bytes(b"y" * 500)
    jobs.finished(left)
    h = c.get("/api/admin/health").json()
    assert h["tempBytes"] == 1500 and h["activeJobs"] == 1
    assert h["queue"] == {"running": 0, "heavyRunning": 0, "waiting": 0}
    assert h["lastCleanup"]["at"] > 0  # the start-up clean-up
    assert c.post("/api/admin/cleanup").status_code == 403  # no Origin
    r = c.post("/api/admin/cleanup", headers=SITE).json()
    assert r["removed"] == 1 and r["tempBytes"] == 1000  # the running job is left alone
    assert running.exists() and not left.exists()
    jobs.finished(running)


# --- B6: error log ---------------------------------------------------------------------------


def test_error_log_keeps_tool_time_and_type_only(c, monkeypatch):
    import sqlite3

    from app import store
    from app.errors import ToolError
    from app.registry import TOOLS, ServerTool

    async def broken(job):
        raise RuntimeError("could quote /work/contract-of-ahmad.pdf")

    async def bad(job):
        raise ToolError("corrupted", "pdf header says: ahmad")

    monkeypatch.setitem(TOOLS, "broken", ServerTool("broken", frozenset({"pdf"}), broken))
    monkeypatch.setitem(TOOLS, "bad", ServerTool("bad", frozenset({"pdf"}), bad))
    c.post("/api/convert/broken", files={"file": ("عقد أحمد.pdf", b"%PDF")})
    c.post("/api/convert/bad", files={"file": ("x.pdf", b"%PDF")})
    c.post("/api/convert/bad", files={"file": ("x.exe", b"MZ")})
    c.post("/api/convert/no-such-tool", files={"file": ("x.pdf", b"%PDF")})
    assert c.get("/api/admin/errors").status_code == 401
    signed_in(c)
    errors = c.get("/api/admin/errors").json()["errors"]
    assert [(e["tool"], e["code"]) for e in errors] == [("bad", "wrong-type"), ("bad", "corrupted"), ("broken", "unknown")]
    assert all(set(e) == {"at", "tool", "code"} and e["at"] > 0 for e in errors)
    con = sqlite3.connect(store.db_path())
    dump = "\n".join(con.iterdump())
    con.close()
    assert "ahmad" not in dump and "أحمد" not in dump and "no-such-tool" not in dump


def test_a_new_password_ends_old_sessions(c, monkeypatch):
    c.cookies.set("olab_admin", login(c).cookies["olab_admin"])
    assert c.get("/api/admin/check").status_code == 204
    monkeypatch.setattr(settings, "admin_password_hash", admin.make_hash("another long password"))
    assert c.get("/api/admin/check", follow_redirects=False).status_code == 302
