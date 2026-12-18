"""The job queue: at most `concurrency` jobs at once, of which at most `heavy_concurrency` heavy ones
(OCR, FFmpeg, LibreOffice, calibre...), so the API can share a server with another application.

Jobs over the limit wait their turn (oldest first) for up to `queue_wait_s`, then get "busy".
The limits are read on every check, so a change from the dashboard applies at once.
"""

import asyncio
import itertools
from contextlib import asynccontextmanager

from . import limits
from .errors import ToolError


class JobQueue:
    def __init__(self) -> None:
        self.reset()

    def reset(self) -> None:
        """Empty queue, new lock: call when the app (and its event loop) starts."""
        self.running = 0
        self.heavy_running = 0
        self._waiting: list[tuple[int, bool]] = []  # (ticket, heavy), in arrival order
        self._tickets = itertools.count()
        self._cond: asyncio.Condition | None = None

    @property
    def waiting(self) -> int:
        return len(self._waiting)

    def _turn(self, ticket: int, heavy: bool) -> bool:
        lim = limits.get()
        if self.running >= lim.concurrency or (heavy and self.heavy_running >= lim.heavy_concurrency):
            return False
        # First come, first served: only jobs that could start now are ahead of us.
        for t, h in self._waiting:
            if t == ticket:
                return True
            if not h or self.heavy_running < lim.heavy_concurrency:
                return False
        return True

    @asynccontextmanager
    async def slot(self, heavy: bool):
        if self._cond is None:
            self._cond = asyncio.Condition()
        cond = self._cond
        ticket = next(self._tickets)
        async with cond:
            self._waiting.append((ticket, heavy))
            try:
                await asyncio.wait_for(cond.wait_for(lambda: self._turn(ticket, heavy)), limits.get().queue_wait_s)
            except TimeoutError:
                raise ToolError("busy") from None
            finally:
                self._waiting.remove((ticket, heavy))
                cond.notify_all()  # the next in line may be able to start now
            self.running += 1
            self.heavy_running += heavy
        try:
            yield
        finally:
            async with cond:
                self.running -= 1
                self.heavy_running -= heavy
                cond.notify_all()

    async def wake(self) -> None:
        """Call after the limits change, so waiting jobs see the new ones."""
        if self._cond is not None:
            async with self._cond:
                self._cond.notify_all()


queue = JobQueue()
