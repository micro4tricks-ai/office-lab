"""The site config the dashboard edits (roadmap Stage 3 B2/B3): which tools the homepage shows, their
order, featured flag, category, names and descriptions, plus the banner and the business CTA.

The site ships its own copy (web/src/lib/site-config.json). Saving here overrides it without a
rebuild: the homepage asks GET /api/site-config and falls back to its bundled copy when the API
can't be reached or nothing is saved. Tools switched off here are refused by /api/convert too.
"""

import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from . import store

CATEGORIES = ("pdf", "image", "document", "data", "office", "ocr", "files", "ebook", "media")
KEY = "site_config"


def _safe_link(v: str) -> str:
    v = v.strip()
    if v and not (re.fullmatch(r"https?://[^\s<>\"']{1,500}", v) or re.fullmatch(r"/(?!/)[^\s<>\"']{0,500}", v)):
        raise ValueError("link must be https://… or a /path on this site")
    return v


class Text(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    desc: str = Field(min_length=1, max_length=600)


class Notice(BaseModel):
    enabled: bool = False
    link: str = Field("", max_length=500)
    ar: str = Field("", max_length=300)
    en: str = Field("", max_length=300)

    _link = field_validator("link")(_safe_link)


class Tool(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9-]{1,60}$")
    enabled: bool
    order: int = Field(ge=-1_000_000, le=1_000_000)
    featured: bool
    category: Literal[CATEGORIES]  # type: ignore[valid-type]
    runsOn: Literal["device", "server"]
    accepts: list[str] = Field(default_factory=list, max_length=80)
    ar: Text
    en: Text

    @field_validator("accepts")
    @classmethod
    def _accepts(cls, v: list[str]) -> list[str]:
        if any(not re.fullmatch(r"[A-Za-z0-9.*/+-]{1,80}", a) for a in v):
            raise ValueError("bad accepts entry")
        return v


class SiteConfig(BaseModel):
    version: Literal[1]
    banner: Notice
    cta: Notice
    tools: list[Tool] = Field(max_length=1000)

    @model_validator(mode="after")
    def _unique(self):
        ids = [t.id for t in self.tools]
        if len(ids) != len(set(ids)):
            raise ValueError("duplicate tool id")
        return self


def saved() -> dict | None:
    return store.get(KEY)


def save(cfg: SiteConfig) -> None:
    store.put(KEY, cfg.model_dump())


def reset() -> None:
    with store.connect() as con:
        con.execute("DELETE FROM kv WHERE key = ?", (KEY,))


def disabled_ids() -> set[str]:
    cfg = saved()
    return {t["id"] for t in cfg["tools"] if not t["enabled"]} if cfg else set()
