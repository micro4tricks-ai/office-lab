"""Per-job temp folders, upload limits, the zip-bomb guard and running external programs safely."""

import asyncio
import logging
import os
import shutil
import signal
import sqlite3
import time
import uuid
import zipfile
from pathlib import Path

from fastapi import UploadFile

from . import limits, stats, store
from .config import settings
from .errors import ToolError

log = logging.getLogger("office-lab")

# Office files, EPUB and the like are ZIPs: refuse ones that unpack to something huge.
ZIP_MAX_ENTRIES = 10_000
ZIP_MAX_UNPACKED = 1024 * 1024 * 1024
ZIP_MAX_RATIO = 200


# Folders of jobs still running: never swept, whatever their age.
_active: set[Path] = set()
# Each finished job's own deletion timer (the sweeper below is the safety net).
_timers: dict[Path, asyncio.TimerHandle] = {}
# For the health page.
last_cleanup: dict[str, float | int] = {"at": 0.0, "removed": 0}
# How often the sweeper looks (seconds); a file lives at most delete_after_min + this.
SWEEP_EVERY_S = 30
MINUTE = 60.0  # seconds (tests shrink it, to check the configured minutes without waiting)


def delete_after_s() -> float:
    return limits.get().delete_after_min * MINUTE


def new_job_dir() -> Path:
    settings.tmp_root.mkdir(parents=True, exist_ok=True)
    d = settings.tmp_root / uuid.uuid4().hex
    d.mkdir(mode=0o700)
    _active.add(d)
    return d


def finished(d: Path) -> None:
    """The job is over: its folder (if still there) is deleted delete_after_min from now at the latest.

    Normally it goes much sooner — as soon as the result has been sent. The folder's time stamp
    becomes the end of the job, which is what the sweeper measures from.
    """
    _active.discard(d)
    try:
        os.utime(d)
    except FileNotFoundError:
        return
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return  # no event loop (a script): the sweeper still covers it
    old = _timers.pop(d, None)
    if old:
        old.cancel()
    _timers[d] = loop.call_later(delete_after_s(), remove, d)


def remove(path: Path) -> None:
    _active.discard(path)
    timer = _timers.pop(path, None)
    if timer:
        timer.cancel()
    shutil.rmtree(path, ignore_errors=True)


def active_jobs() -> int:
    return len(_active)


def sweep(now: float | None = None, everything: bool = False) -> int:
    """Deletes finished job folders older than delete_after_min (or all of them: `everything`).

    Folders of running jobs are left alone. Runs at start-up with everything=True (no job can be
    running yet, and none of the old ones can be downloaded any more).
    """
    removed = 0
    if settings.tmp_root.exists():
        limit = (now or time.time()) - delete_after_s()
        for d in settings.tmp_root.iterdir():
            if d in _active:
                continue
            try:
                if everything or d.stat().st_mtime < limit:
                    remove(d) if d.is_dir() else d.unlink()
                    removed += 1
            except FileNotFoundError:
                pass
    last_cleanup.update(at=time.time(), removed=removed)
    return removed


def temp_bytes() -> int:
    """Disk space the job folders use now (for the health page)."""
    total = 0
    if settings.tmp_root.exists():
        for p in settings.tmp_root.rglob("*"):
            try:
                if p.is_file():
                    total += p.stat().st_size
            except OSError:
                pass
    return total


async def sweeper() -> None:
    while True:
        try:
            sweep()
            store.prune()
            stats.prune()
        except (OSError, sqlite3.Error) as e:  # never let the sweeper die
            log.warning("sweep failed: %s", type(e).__name__)
        await asyncio.sleep(SWEEP_EVERY_S)


async def save_upload(upload: UploadFile, dest: Path, limit: int | None = None) -> int:
    """Copies an upload to `dest` in chunks, stopping as soon as it passes the size limit."""
    limit = limits.get().max_bytes if limit is None else limit
    size = 0
    with dest.open("wb") as out:
        while chunk := await upload.read(1024 * 1024):
            size += len(chunk)
            if size > limit:
                raise ToolError("too-big")
            out.write(chunk)
    if size == 0:
        raise ToolError("corrupted", "empty file")
    return size


def check_zip(path: Path) -> None:
    """Zip-bomb guard for ZIP-based inputs (DOCX, XLSX, PPTX, ODT, EPUB...)."""
    if not zipfile.is_zipfile(path):
        return
    try:
        with zipfile.ZipFile(path) as z:
            infos = z.infolist()
    except zipfile.BadZipFile as e:
        raise ToolError("corrupted") from e
    if len(infos) > ZIP_MAX_ENTRIES:
        raise ToolError("too-big", "too many entries")
    unpacked = sum(i.file_size for i in infos)
    packed = max(1, sum(i.compress_size for i in infos))
    if unpacked > ZIP_MAX_UNPACKED or (unpacked > 50 * 1024 * 1024 and unpacked / packed > ZIP_MAX_RATIO):
        raise ToolError("too-big", "unpacks too large")


# Only what the tools need; nothing from the API's own environment leaks to them.
_ENV_KEEP = ("PATH", "LANG", "LC_ALL", "HOME", "TMPDIR", "PYTHONPATH", "QT_QPA_PLATFORM", "QTWEBENGINE_CHROMIUM_FLAGS",
             "TESSDATA_PREFIX", "OMP_THREAD_LIMIT", "SYSTEMROOT")


def _env(cwd: Path) -> dict[str, str]:
    env = {k: v for k, v in os.environ.items() if k in _ENV_KEEP}
    # Programs that write caches/config (calibre, fontconfig) do it inside the job folder.
    env.update(HOME=str(cwd), TMPDIR=str(cwd), OMP_THREAD_LIMIT="1")
    return env


def _kill(proc: asyncio.subprocess.Process) -> None:
    try:
        if hasattr(os, "killpg"):
            os.killpg(proc.pid, signal.SIGKILL)  # the whole group: some tools spawn helpers
        else:
            proc.kill()
    except ProcessLookupError:
        pass


async def run(args: list[str], cwd: Path, timeout: float) -> tuple[int, str]:
    """Runs a program without a shell, in its own process group, killed at the timeout.

    Returns (exit code, stderr). Never logs output: it can quote the user's file.
    """
    proc = await asyncio.create_subprocess_exec(
        *args,
        cwd=cwd,
        env=_env(cwd),
        stdin=asyncio.subprocess.DEVNULL,
        stdout=asyncio.subprocess.DEVNULL,
        stderr=asyncio.subprocess.PIPE,
        start_new_session=True,
    )
    try:
        _, err = await asyncio.wait_for(proc.communicate(), timeout)
    except asyncio.TimeoutError:
        _kill(proc)
        await proc.wait()
        raise ToolError("timeout") from None
    except asyncio.CancelledError:  # the client went away
        _kill(proc)
        raise
    return proc.returncode or 0, err.decode("utf-8", "replace")[-4000:]
