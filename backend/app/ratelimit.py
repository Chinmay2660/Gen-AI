"""In-memory sliding-window rate limiter (per client, per bucket).

shortcut: counters live in this process, so they reset on restart and aren't shared between workers;
move to Redis if you run several server processes.
"""
import hashlib
import threading
import time
from collections import defaultdict, deque

from fastapi import Request

from . import config
from .errors import AppError

_hits: dict[tuple[str, str], deque] = defaultdict(deque)
_lock = threading.Lock()
WINDOW = 60.0


def _client_id(request: Request) -> str:
    token = request.headers.get("authorization")
    if token:  # authenticated clients are limited per key, not per shared IP
        return "k:" + hashlib.sha256(token.encode()).hexdigest()[:16]
    return "ip:" + (request.client.host if request.client else "unknown")


def rate_limit(bucket: str):
    def dependency(request: Request) -> None:
        limit = config.RATE_LIMITS[bucket]
        now = time.monotonic()
        key = (_client_id(request), bucket)
        with _lock:
            q = _hits[key]
            while q and now - q[0] > WINDOW:
                q.popleft()
            if len(q) >= limit:
                retry = max(1, int(WINDOW - (now - q[0])) + 1)
                raise AppError(f"Too many requests. Please try again in {retry}s.", 429, headers={"Retry-After": str(retry)})
            q.append(now)
    return dependency
