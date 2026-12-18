"""The limits in force: the environment's defaults (app/config.py) with any changes saved at run time.

Each limit has bounds; MAX_MB from the environment is also the ceiling for uploads, because the
proxy in front (Caddy's BODY_MAX) is set from it and can't be changed from here.
"""

from dataclasses import asdict, dataclass

from . import store
from .config import settings


@dataclass(frozen=True)
class Limits:
    max_mb: int
    max_files: int
    daily_jobs: int
    concurrency: int
    heavy_concurrency: int
    queue_wait_s: int
    job_timeout_s: int
    delete_after_min: int

    @property
    def max_bytes(self) -> int:
        return self.max_mb * 1024 * 1024


def bounds() -> dict[str, tuple[int, int]]:
    return {
        "max_mb": (1, settings.max_mb),
        "max_files": (1, 200),
        "daily_jobs": (0, 100_000),
        "concurrency": (1, 32),
        "heavy_concurrency": (1, 32),
        "queue_wait_s": (5, 900),
        "job_timeout_s": (10, 3600),
        "delete_after_min": (1, 1440),
    }


def defaults() -> Limits:
    return Limits(**{k: getattr(settings, k) for k in Limits.__dataclass_fields__})


_cache: Limits | None = None


def get() -> Limits:
    global _cache
    if _cache is None:
        base = asdict(defaults())
        saved = store.get("limits", {}) or {}
        for k, (lo, hi) in bounds().items():
            v = saved.get(k, base[k])
            base[k] = min(hi, max(lo, int(v))) if isinstance(v, int) and not isinstance(v, bool) else base[k]
        _cache = Limits(**base)
    return _cache


def save(changes: dict) -> Limits:
    """Validates and stores new values (unknown keys or out-of-range values raise ValueError)."""
    b = bounds()
    clean = {}
    for k, v in changes.items():
        if k not in b or not isinstance(v, int) or isinstance(v, bool) or not b[k][0] <= v <= b[k][1]:
            raise ValueError(k)
        clean[k] = v
    store.put("limits", {**(store.get("limits", {}) or {}), **clean})
    reset()
    return get()


def reset() -> None:
    global _cache
    _cache = None
