"""Admin dashboard API (roadmap Stage 3, Part B). One admin, no registration.

The password is set as an Argon2id hash in ADMIN_PASSWORD_HASH (make one with
`python -m app.admin hash`); without it every admin endpoint answers 404. A login gives an
HTTP-only, Secure, SameSite=Strict session cookie; only a SHA-256 of the token is stored. Failed
logins are limited per IP address (and for everyone together). Changes need a same-site Origin.

Caddy asks GET /api/admin/check before serving any /admin page (forward_auth), so the dashboard's
own files are not reachable without a session either.
"""

import asyncio
import getpass
import hashlib
import ipaddress
import secrets
import sys
import time
from dataclasses import asdict

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import APIRouter, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse
from pydantic import BaseModel, Field
from slowapi.util import get_remote_address

from . import limits, siteconfig, store
from .config import settings
from .jobqueue import queue

COOKIE = "olab_admin"
WINDOW_S = 15 * 60
# Password checks (Argon2 is slow and memory-hard on purpose) run at most CHECKS at a time; a
# request that can't get a turn within CHECK_WAIT_S is told to try again (429 'busy') instead of
# piling up. With many wrong passwords from everywhere, each check also holds its turn for
# GLOBAL_DELAY_S, so guessing tops out at about CHECKS per second in all. Never a hard lockout:
# the owner may only need a second try while an attack is going on.
CHECKS = 2
CHECK_WAIT_S = 5.0
GLOBAL_DELAY_S = 1.0
_checks: asyncio.Semaphore | None = None


def reset_checks() -> None:
    """A fresh counter of turns when the app (and its event loop) starts."""
    global _checks
    _checks = None


async def _checked(password: str, slow: bool) -> bool | None:
    """True/False for the password, None when no turn came in time."""
    global _checks
    if _checks is None:
        _checks = asyncio.Semaphore(CHECKS)
    try:
        await asyncio.wait_for(_checks.acquire(), CHECK_WAIT_S)
    except TimeoutError:
        return None
    try:
        if slow:
            await asyncio.sleep(GLOBAL_DELAY_S)
        return await asyncio.to_thread(_verify, password)
    finally:
        _checks.release()
_hasher = PasswordHasher()  # Argon2id, the library's (OWASP-level) defaults

router = APIRouter(prefix="/api/admin")


def _enabled() -> bool:
    return bool(settings.admin_password_hash)


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def new_session() -> str:
    token = secrets.token_urlsafe(32)
    now = time.time()
    with store.connect() as con:
        con.execute("DELETE FROM sessions WHERE expires < ?", (now,))
        con.execute("INSERT INTO sessions (token, expires) VALUES (?, ?)", (_digest(token), now + settings.admin_session_h * 3600))
    return token


def valid_session(request: Request) -> bool:
    token = request.cookies.get(COOKIE)
    if not _enabled() or not token:
        return False
    with store.connect() as con:
        row = con.execute("SELECT expires FROM sessions WHERE token = ?", (_digest(token),)).fetchone()
    return bool(row and row[0] > time.time())


def end_session(request: Request) -> None:
    token = request.cookies.get(COOKIE)
    if token:
        with store.connect() as con:
            con.execute("DELETE FROM sessions WHERE token = ?", (_digest(token),))


def same_site(request: Request) -> bool:
    """Changes must come from this site's own pages (a second guard next to SameSite=Strict)."""
    origin = request.headers.get("origin")
    if not origin:
        return False
    host = request.headers.get("x-forwarded-host") or request.headers.get("host", "")
    return origin.split("://", 1)[-1] == host


def _reserve(ip_key: str) -> tuple[int | None, int]:
    """Counts this attempt if the IP still has tries left, in one transaction (so requests sent
    all at once can't pass the limit together). Returns (attempt row or None when refused,
    failures from everyone in the window). Refused attempts are not counted."""
    now = time.time()
    since = now - WINDOW_S
    with store.connect() as con:  # one lock + one transaction: check and insert can't interleave
        con.execute("DELETE FROM logins WHERE at < ?", (since,))
        mine = con.execute("SELECT COUNT(*) FROM logins WHERE ip = ? AND at >= ?", (ip_key, since)).fetchone()[0]
        everyone = con.execute("SELECT COUNT(*) FROM logins WHERE at >= ?", (since,)).fetchone()[0]
        if mine >= settings.admin_login_tries:
            return None, everyone
        row = con.execute("INSERT INTO logins (ip, at) VALUES (?, ?)", (ip_key, now)).lastrowid
    return row, everyone


def _login_key(ip: str) -> str:
    """IPv6 visitors get a whole /64 each (one home or server), so they can't rotate addresses."""
    try:
        addr = ipaddress.ip_address(ip)
        if addr.version == 6:
            ip = str(ipaddress.ip_network(f"{addr}/64", strict=False))
    except ValueError:
        pass
    return store.ip_key(ip)


def _record_failure(ip_key: str) -> int:
    with store.connect() as con:
        return con.execute("INSERT INTO logins (ip, at) VALUES (?, ?)", (ip_key, time.time())).lastrowid


def _forget(row: int) -> None:
    with store.connect() as con:
        con.execute("DELETE FROM logins WHERE rowid = ?", (row,))


def guard(request: Request) -> JSONResponse | None:
    """None when the request may go on; otherwise the answer to send."""
    if not _enabled():
        return JSONResponse({"code": "not-found"}, status_code=404)
    if not valid_session(request):
        return JSONResponse({"code": "login"}, status_code=401)
    if request.method not in ("GET", "HEAD") and not same_site(request):
        return JSONResponse({"code": "origin"}, status_code=403)
    return None


def _verify(password: str) -> bool:
    try:
        return _hasher.verify(settings.admin_password_hash, password)
    except (VerificationError, InvalidHashError):
        return False


class Login(BaseModel):
    password: str = Field(min_length=1, max_length=256)


@router.post("/login")
async def login(request: Request, body: Login):
    if not _enabled():
        return JSONResponse({"code": "not-found"}, status_code=404)
    if not same_site(request):
        return JSONResponse({"code": "origin"}, status_code=403)
    ip_key = _login_key(get_remote_address(request))
    # Counted before checking, so requests sent all at once can't slip past the limit together;
    # a right password takes its attempt back.
    attempt, everyone = _reserve(ip_key)
    if attempt is None:
        return JSONResponse({"code": "too-many"}, status_code=429)
    ok = await _checked(body.password, slow=everyone >= settings.admin_login_tries * 10)
    if ok is None:
        _forget(attempt)  # not checked: doesn't count
        return JSONResponse({"code": "busy"}, status_code=429)
    if not ok:
        return JSONResponse({"code": "wrong"}, status_code=401)
    _forget(attempt)
    res = JSONResponse({"ok": True})
    res.set_cookie(COOKIE, new_session(), max_age=settings.admin_session_h * 3600, path="/", httponly=True,
                   secure=settings.cookie_secure, samesite="strict")
    return res


@router.post("/logout")
async def logout(request: Request):
    end_session(request)
    res = JSONResponse({"ok": True})
    res.delete_cookie(COOKIE, path="/", httponly=True, secure=settings.cookie_secure, samesite="strict")
    return res


@router.get("/check")
async def check(request: Request):
    """For Caddy's forward_auth on /admin pages: 204 with a session, else back to the login page."""
    if valid_session(request):
        return Response(status_code=204)
    if not _enabled():
        return JSONResponse({"code": "not-found"}, status_code=404)
    return RedirectResponse("/admin/login/", status_code=302)


@router.get("/session")
async def session(request: Request):
    """Whether the dashboard is on, and whether this browser is logged in."""
    return {"enabled": _enabled(), "loggedIn": valid_session(request)}


# --- B2/B3: the site config (tools manager, banner, CTA) ---


@router.get("/site-config")
async def get_site_config(request: Request):
    if (no := guard(request)) is not None:
        return no
    return {"config": siteconfig.saved()}


@router.put("/site-config")
async def put_site_config(request: Request, body: siteconfig.SiteConfig):
    if (no := guard(request)) is not None:
        return no
    siteconfig.save(body)
    return {"ok": True}


@router.delete("/site-config")
async def delete_site_config(request: Request):
    """Back to the site's bundled config."""
    if (no := guard(request)) is not None:
        return no
    siteconfig.reset()
    return {"ok": True}


# --- B3: limits and the auto-delete minutes (the banner and CTA live in the site config) ---


@router.get("/settings")
async def get_settings(request: Request):
    if (no := guard(request)) is not None:
        return no
    return {
        "limits": asdict(limits.get()),
        "defaults": asdict(limits.defaults()),
        "bounds": {k: {"min": lo, "max": hi} for k, (lo, hi) in limits.bounds().items()},
    }


@router.put("/settings")
async def put_settings(request: Request):
    if (no := guard(request)) is not None:
        return no
    try:
        body = await request.json()
        if not isinstance(body, dict):
            raise ValueError("body")
        new = limits.save(body)
    except ValueError as e:
        return JSONResponse({"code": "bad-value", "field": str(e)}, status_code=422)
    await queue.wake()  # waiting jobs see new concurrency limits at once
    return {"limits": asdict(new)}


def make_hash(password: str) -> str:
    return _hasher.hash(password)


if __name__ == "__main__":
    if sys.argv[1:] != ["hash"]:
        sys.exit("usage: python -m app.admin hash")
    pw = getpass.getpass("New admin password (12+ characters): ")
    if len(pw) < 12:
        sys.exit("Too short: use at least 12 characters.")
    if pw != getpass.getpass("Again: "):
        sys.exit("The two passwords differ.")
    h = make_hash(pw)
    print("\nPut this line in deploy/.env (the $ signs are doubled for Docker Compose):\n")
    print("ADMIN_PASSWORD_HASH=" + h.replace("$", "$$"))
