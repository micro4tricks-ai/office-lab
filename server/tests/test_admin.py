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
