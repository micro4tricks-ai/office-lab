"""Office Lab API: the conversions a browser can't do (Office → PDF, ebooks, OCRmyPDF, Ghostscript...)."""

import asyncio
import json
import logging
import mimetypes
import re
import shutil
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, File, Form, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import BaseModel, Field
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.background import BackgroundTask

from . import admin, gotenberg, limits, siteconfig, stats, store, tools  # noqa: F401  (tools: registers every server tool)
from .config import settings
from .errors import ToolError
from .jobqueue import queue
from .keys import key_name
from .jobs import check_zip, finished, new_job_dir, remove, save_upload, sweep, sweeper
from .registry import TOOLS, Job
from .tools.office import check_url

for _ext, _type in {".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    ".epub": "application/epub+zip", ".azw3": "application/vnd.amazon.ebook",
                    ".mobi": "application/x-mobipocket-ebook", ".fb2": "application/x-fictionbook+xml",
                    ".md": "text/markdown", ".tex": "application/x-tex", ".rst": "text/x-rst",
                    ".odt": "application/vnd.oasis.opendocument.text", ".webp": "image/webp"}.items():
    mimetypes.add_type(_type, _ext)

log = logging.getLogger("office-lab")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

ASSET_TYPES = {"woff2", "woff", "ttf", "otf", "css", "js", "png", "jpg", "jpeg", "gif", "svg", "webp"}
# Room for the multipart envelope and html-to-pdf's fonts on top of MAX_MB.
BODY_SLACK = 20 * 1024 * 1024
# Extra time past a job's timeout before it is stopped from here (the tools stop their own programs).
TIMEOUT_GRACE_S = 30


@asynccontextmanager
async def lifespan(app: FastAPI):
    limits.reset()
    queue.reset()
    sweep(everything=True)  # files from before a restart can't be downloaded any more
    task = asyncio.create_task(sweeper())
    yield
    task.cancel()


def rate_key(request: Request) -> str:
    """Requests with a valid API key are counted per key, the rest per IP address."""
    try:
        name = key_name(request)
    except ToolError:
        name = None  # refused in the endpoint
    return f"key:{name}" if name else get_remote_address(request)


def rate_for(key: str) -> str:
    return settings.key_rate_limit if key.startswith("key:") else settings.rate_limit


limiter = Limiter(key_func=rate_key)
app = FastAPI(title="Office Lab API", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.state.limiter = limiter
app.include_router(admin.router)
if settings.cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["*"],
        expose_headers=["Content-Disposition", "X-Office-Lab-Note"],
        max_age=3600,
    )


def error(code: str, status: int | None = None) -> JSONResponse:
    return JSONResponse({"code": code}, status_code=status or ToolError(code).status)


@app.exception_handler(ToolError)
async def tool_error(request: Request, e: ToolError):
    # The error log (roadmap Stage 3 B6): tool, time and the error code — nothing else.
    tool_id = request.path_params.get("tool_id")
    if tool_id in TOOLS:
        try:
            stats.record_error(tool_id, e.code)
        except Exception as err:  # the log must never break an answer
            log.warning("error log failed: %s", type(err).__name__)
    return error(e.code)


@app.exception_handler(RateLimitExceeded)
async def rate_limited(_: Request, __: RateLimitExceeded):
    return error("busy", 429)


@app.middleware("http")
async def body_limit(request: Request, call_next):
    """Refuses oversized uploads before reading them (Caddy also caps the body)."""
    length = request.headers.get("content-length")
    if length and length.isdigit() and int(length) > limits.get().max_bytes + BODY_SLACK:
        return error("too-big")
    return await call_next(request)


@app.get("/api/health")
async def health():
    return {"ok": True}


async def available() -> list[str]:
    gotenberg_ok = await gotenberg.available()
    off = siteconfig.disabled_ids()
    return [
        t.id
        for t in TOOLS.values()
        if t.id not in off and all(gotenberg_ok if n == "gotenberg" else shutil.which(n) for n in t.needs)
    ]


@app.get("/api/site-config")
async def site_config():
    """The config saved in the dashboard; null = use the site's bundled copy."""
    return JSONResponse({"config": siteconfig.saved()}, headers={"Cache-Control": "no-cache"})


# --- Anonymous statistics from the pages (roadmap Stage 3 B4; see app/stats.py) ---


class RunEvent(BaseModel):
    tool: str = Field(pattern=r"^[a-z0-9-]{1,60}$")
    ok: bool
    ms: float = Field(ge=0, le=3_600_000)


class SearchEvent(BaseModel):
    q: str = Field(min_length=2, max_length=200)


@app.post("/api/stats/run", status_code=204)
@limiter.limit("120/minute")
async def stat_run(request: Request, body: RunEvent):
    """A tool that ran in the visitor's browser: its id, worked or not, how long. Nothing else."""
    if body.tool not in stats.KNOWN:
        return JSONResponse({"code": "not-found"}, status_code=422)
    stats.record_run(body.tool, "device", body.ok, body.ms)
    return Response(status_code=204)


@app.post("/api/stats/search", status_code=204)
@limiter.limit("30/minute")
async def stat_search(request: Request, body: SearchEvent):
    """A search that found no tool (the words only)."""
    stats.record_search(body.q)
    return Response(status_code=204)


@app.get("/api/capabilities")
async def capabilities():
    lim = limits.get()
    return {"tools": await available(), "maxMB": lim.max_mb, "maxFiles": lim.max_files,
            "dailyJobs": lim.daily_jobs, "deleteAfterMin": lim.delete_after_min}


def ext_of(name: str) -> str:
    return Path(name).suffix.lower().lstrip(".")


def safe_stem(name: str) -> str:
    """The upload's base name for the download: no path, no control or reserved characters."""
    stem = Path(name.replace("\\", "/").split("/")[-1]).stem
    stem = re.sub(r'[\x00-\x1f<>:"/\\|?*]', "", stem).strip(" .")
    return stem[:120] or "document"


@app.post("/api/convert/{tool_id}")
@limiter.limit(rate_for)
async def convert(
    request: Request,
    tool_id: str,
    file: Annotated[UploadFile | None, File()] = None,
    assets: Annotated[list[UploadFile] | None, File()] = None,
    url: Annotated[str | None, Form()] = None,
    options: Annotated[str, Form()] = "{}",
):
    keyed = key_name(request) is not None  # a wrong key is refused, not quietly treated as anonymous
    tool = TOOLS.get(tool_id)
    if tool is None:
        raise ToolError("not-found")
    if tool_id in siteconfig.disabled_ids():  # switched off in the dashboard
        raise ToolError("disabled")
    lim = limits.get()
    try:
        raw = json.loads(options)
        if not isinstance(raw, dict):
            raise ValueError
    except ValueError:
        raise ToolError("bad-options") from None
    opts = tool.parse_options(raw)

    if tool.accepts:
        if file is None or not file.filename:
            raise ToolError("nothing")
        ext = ext_of(file.filename)
        if ext not in tool.accepts:
            raise ToolError("wrong-type")
    elif not url:
        raise ToolError("nothing")
    else:
        check_url(url)  # refuse internal addresses at once, not after waiting in the queue
    if assets and not tool.assets:
        raise ToolError("bad-options")
    if (1 if file is not None else 0) + len(assets or []) > lim.max_files:
        raise ToolError("too-many-files")
    # Programs with an API key have their own limits; visitors get a number of jobs per day.
    counted = not keyed
    if counted and not store.count_job(get_remote_address(request), lim.daily_jobs):
        raise ToolError("daily-limit")

    try:
        async with queue.slot(tool.heavy):
            counted = False  # it runs: it counts, whatever the result
            out, job = await _run(tool, file if tool.accepts else None, ext if tool.accepts else "", assets, url, opts, lim)
    finally:
        if counted:  # turned away before running ("busy"): give the job back
            store.uncount_job(get_remote_address(request))

    headers = {"X-Office-Lab-Note": job.note} if job.note else {}
    return FileResponse(
        out,
        media_type=mimetypes.guess_type(out.name)[0] or "application/octet-stream",
        filename=f"{job.stem}{out.suffix}",
        headers=headers,
        # Sent: delete now. (If the visitor never collects it, finished()'s timer and the sweeper do.)
        background=BackgroundTask(remove, job.dir),
    )


async def _run(tool, file: UploadFile | None, ext: str, assets, url, opts, lim) -> tuple[Path, Job]:
    started = time.monotonic()
    job_dir = new_job_dir()
    status, size = "error", 0
    timeout = min(tool.timeout, lim.job_timeout_s)
    try:
        job = Job(dir=job_dir, src=None, ext="", options=opts, url=url, timeout=timeout)
        if file is not None:
            job.ext = ext
            job.stem = safe_stem(file.filename)
            job.src = job_dir / f"input.{ext}"  # never the user's name on disk
            size = await save_upload(file, job.src, lim.max_bytes)
            check_zip(job.src)
        if assets:
            (job_dir / "assets").mkdir()
            budget = lim.max_bytes - size
            for a in assets:
                name = Path((a.filename or "").replace("\\", "/")).name
                if ext_of(name) not in ASSET_TYPES or not re.fullmatch(r"[A-Za-z0-9._-]{1,100}", name) or name == "index.html":
                    raise ToolError("bad-options", "asset name")
                dest = job_dir / "assets" / name
                budget -= await save_upload(a, dest, budget)
                job.assets.append(dest)
        try:
            # The tools stop their programs at job.timeout; this catches anything that doesn't.
            out = await asyncio.wait_for(tool.run(job), timeout + TIMEOUT_GRACE_S)
        except TimeoutError:
            raise ToolError("timeout") from None
        status = "ok"
    except ToolError:
        remove(job_dir)
        raise
    except Exception as e:
        remove(job_dir)
        # Only the kind of error: a message could quote the file.
        log.warning("convert %s failed: %s", tool.id, type(e).__name__)
        raise ToolError("unknown") from None
    except BaseException:
        remove(job_dir)
        raise
    finally:
        # Never the file name or contents: only what's needed to watch the service.
        elapsed = time.monotonic() - started
        log.info("convert %s %s %.1fs in=%d", tool.id, status, elapsed, size if status == "ok" else -1)
        try:
            stats.record_run(tool.id, "server", status == "ok", elapsed * 1000)
        except Exception as e:  # statistics must never break a conversion
            log.warning("stats failed: %s", type(e).__name__)
    finished(job_dir)
    return out, job
