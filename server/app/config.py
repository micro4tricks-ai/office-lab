"""Settings, read once from the environment (see deploy/.env.example).

The limits here are the defaults; app/limits.py lets them be changed at run time, within the
bounds set here (an upload can't be raised past MAX_MB, which the proxy also enforces).
"""

import os
import tempfile
from dataclasses import dataclass, field
from pathlib import Path


def _int(name: str, default: int, *fallbacks: str) -> int:
    for key in (name, *fallbacks):
        value = os.environ.get(key, "").strip()  # empty (compose passes "") = not set
        if value:
            return int(value)
    return default


def _list(name: str) -> list[str]:
    return [v.strip() for v in os.environ.get(name, "").split(",") if v.strip()]


@dataclass
class Settings:
    # --- Limits (defaults; app/limits.py can change them at run time) ---
    max_mb: int = field(default_factory=lambda: _int("MAX_MB", 100))
    # Files in one job (the main file + extra files such as html-to-pdf's images and fonts).
    max_files: int = field(default_factory=lambda: _int("MAX_FILES", 40))
    # Conversions per visitor (IP address) per day; 0 = no daily limit. API keys are not counted.
    daily_jobs: int = field(default_factory=lambda: _int("DAILY_JOBS", 100))
    # Conversions running at once, and how many of them may be heavy (OCR, FFmpeg, LibreOffice...).
    concurrency: int = field(default_factory=lambda: _int("CONCURRENCY", 2))
    heavy_concurrency: int = field(default_factory=lambda: _int("HEAVY_CONCURRENCY", 1))
    # Longest a job may wait for a free slot before the visitor is told the server is busy.
    queue_wait_s: int = field(default_factory=lambda: _int("QUEUE_WAIT_S", 300))
    # Longest any one job may run (each tool also has its own timeout; the shorter one wins).
    job_timeout_s: int = field(default_factory=lambda: _int("JOB_TIMEOUT_S", 900))
    # Every uploaded and generated file is deleted at most this many minutes after its job ends
    # (normally at once, when the result has been sent). RETENTION_MIN is the old name.
    delete_after_min: int = field(default_factory=lambda: _int("DELETE_AFTER_MIN", 10, "RETENTION_MIN"))

    rate_limit: str = field(default_factory=lambda: os.environ.get("RATE_LIMIT", "30/minute"))
    # API keys for other programs ("name:sha256,..." — see app/keys.py) and their limit, per key.
    api_keys: list[str] = field(default_factory=lambda: _list("API_KEYS"))
    key_rate_limit: str = field(default_factory=lambda: os.environ.get("KEY_RATE_LIMIT", "120/minute"))
    tmp_root: Path = field(
        default_factory=lambda: Path(os.environ.get("TMP_ROOT", tempfile.gettempdir())) / "office-lab-jobs"
    )
    # Settings changed at run time, daily counters, statistics (SQLite). Never a file or a file name.
    data_dir: Path = field(
        default_factory=lambda: Path(os.environ.get("DATA_DIR", "").strip() or Path(tempfile.gettempdir()) / "office-lab-data")
    )
    # "Days" for the daily limit and the statistics start at midnight in this UTC offset (3 = Riyadh).
    tz_offset_h: int = field(default_factory=lambda: _int("TZ_OFFSET_HOURS", 3))
    gotenberg_url: str = field(default_factory=lambda: os.environ.get("GOTENBERG_URL", "http://gotenberg:3000"))
    # Other sites allowed to call the API (e.g. the GitHub Pages copy); empty = same origin only.
    cors_origins: list[str] = field(default_factory=lambda: _list("CORS_ORIGINS"))

    # --- Admin dashboard (/admin) ---
    # Argon2id hash of the one admin password (python -m app.admin hash). Empty = no dashboard.
    admin_password_hash: str = field(default_factory=lambda: os.environ.get("ADMIN_PASSWORD_HASH", "").strip())
    admin_session_h: int = field(default_factory=lambda: _int("ADMIN_SESSION_HOURS", 12))
    # Failed logins allowed per IP address in 15 minutes (past 10x that from everyone, all slow down).
    admin_login_tries: int = field(default_factory=lambda: _int("ADMIN_LOGIN_TRIES", 5))
    # The session cookie is HTTPS-only. COOKIE_SECURE=0 only for plain http://localhost tests.
    cookie_secure: bool = field(default_factory=lambda: os.environ.get("COOKIE_SECURE", "1").strip() != "0")


settings = Settings()
