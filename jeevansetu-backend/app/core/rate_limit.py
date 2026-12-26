"""Lightweight sliding-window in-memory rate limiter for sensitive endpoints.

Note: For multi-instance horizontal scaling, replace this in-memory store
with a shared Redis-backed rate limiter.
"""

import asyncio
import time
from collections import defaultdict, deque
from collections.abc import Callable, Coroutine
from typing import Any

from fastapi import Request

from app.core.config import settings
from app.core.exceptions import RateLimitException


class InMemoryRateLimiter:
    """Async-safe sliding-window rate limiter keyed by (scope, client_ip)."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = asyncio.Lock()

    async def check(self, key: str, max_requests: int, window_seconds: int = 60) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        async with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= max_requests:
                raise RateLimitException(
                    f"Rate limit exceeded ({max_requests} requests per {window_seconds}s)."
                )
            bucket.append(now)

    async def reset(self) -> None:
        async with self._lock:
            self._hits.clear()


rate_limiter = InMemoryRateLimiter()


def limit_requests(
    scope: str,
    max_requests_getter: Callable[[], int],
    window_seconds: int = 60,
) -> Callable[[Request], Coroutine[Any, Any, None]]:
    """Return a FastAPI dependency that enforces a per-IP sliding window limit."""

    async def _dependency(request: Request) -> None:
        if not settings.RATE_LIMIT_ENABLED:
            return
        client_host = request.client.host if request.client else "unknown"
        forwarded_for = request.headers.get("X-Forwarded-For")
        if forwarded_for:
            client_host = forwarded_for.split(",")[0].strip()
        key = f"{scope}:{client_host}"
        await rate_limiter.check(key, max_requests=max_requests_getter(), window_seconds=window_seconds)

    return _dependency
