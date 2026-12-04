import time
from collections import defaultdict, deque
from collections.abc import Callable, Coroutine
from typing import Any

from fastapi import Depends, HTTPException, Request, status

from app.core.deps import get_current_user
from app.models.user import User

_buckets: dict[str, deque[float]] = defaultdict(deque)


def clear_rate_limits() -> None:
    """Reset in-memory rate limit buckets (useful in tests)."""
    _buckets.clear()


def _check_bucket(key: str, max_requests: int, window_seconds: int) -> None:
    now = time.monotonic()
    cutoff = now - window_seconds
    bucket = _buckets[key]
    while bucket and bucket[0] < cutoff:
        bucket.popleft()

    if len(bucket) >= max_requests:
        retry_after = max(1, int(bucket[0] + window_seconds - now))
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many requests. Please slow down.",
            headers={"Retry-After": str(retry_after)},
        )
    bucket.append(now)


def rate_limit_ip(
    scope: str, max_requests: int = 10, window_seconds: int = 60
) -> Callable[[Request], Coroutine[Any, Any, None]]:
    """Dependency that rate-limits requests by client IP address."""

    async def _dependency(request: Request) -> None:
        client_ip = request.client.host if request.client else "unknown"
        _check_bucket(f"ip:{scope}:{client_ip}", max_requests, window_seconds)

    return _dependency


def rate_limit_user(
    scope: str, max_requests: int = 20, window_seconds: int = 60
) -> Callable[[User], Coroutine[Any, Any, None]]:
    """Dependency that rate-limits authenticated requests by user_id."""

    async def _dependency(current_user: User = Depends(get_current_user)) -> None:
        _check_bucket(f"user:{scope}:{current_user.id}", max_requests, window_seconds)

    return _dependency
