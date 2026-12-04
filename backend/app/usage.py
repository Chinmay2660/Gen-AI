"""Token + cost tracking. One JSON line per OpenAI call in usage.jsonl.

Costs are ESTIMATES from PRICES (USD per 1M tokens). Models missing from the table are counted in tokens but have
no cost; add them to PRICES or set PRICES_JSON='{"model":[input,output]}' in .env.
"""
import json
import os
import threading
import time
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional

from . import config

PRICES: dict[str, tuple[float, float]] = {
    "gpt-4o": (2.50, 10.00), "gpt-4o-mini": (0.15, 0.60), "gpt-4.1": (2.00, 8.00), "gpt-4.1-mini": (0.40, 1.60),
    "gpt-5": (1.25, 10.00), "gpt-5-mini": (0.25, 2.00), "gpt-5-nano": (0.05, 0.40),
    "text-embedding-3-small": (0.02, 0.0),
}
PRICES.update({k: tuple(v) for k, v in json.loads(os.getenv("PRICES_JSON", "{}")).items()})
_lock = threading.Lock()


@dataclass(frozen=True)
class Ctx:
    user_id: Optional[str] = None
    chat_id: Optional[str] = None


def cost_of(model: str, tokens_in: int, tokens_out: int) -> Optional[float]:
    price = PRICES.get(model)
    return None if price is None else (tokens_in * price[0] + tokens_out * price[1]) / 1_000_000


def record(ctx: Optional[Ctx], kind: str, model: str, tokens_in: int, tokens_out: int = 0) -> None:
    ctx = ctx or Ctx()
    row = {"ts": datetime.now(timezone.utc).isoformat(timespec="seconds"), "userId": ctx.user_id, "chatId": ctx.chat_id,
           "kind": kind, "model": model, "in": tokens_in, "out": tokens_out, "cost": cost_of(model, tokens_in, tokens_out)}
    with _lock, config.USAGE_FILE.open("a", encoding="utf-8") as f:
        f.write(json.dumps(row) + "\n")


def record_openai(ctx: Optional[Ctx], kind: str, model: str, u) -> None:
    """Log a chat/embedding `usage` object from the OpenAI SDK (ignored when absent)."""
    if u:
        record(ctx, kind, model, getattr(u, "prompt_tokens", 0) or 0, getattr(u, "completion_tokens", 0) or 0)


def _rows() -> list[dict]:
    if not config.USAGE_FILE.exists():
        return []
    out = []
    for line in config.USAGE_FILE.read_text(encoding="utf-8").splitlines():
        try:
            out.append(json.loads(line))
        except json.JSONDecodeError:
            continue
    return out


def _agg(rows: list[dict]) -> dict:
    cost = sum(r["cost"] for r in rows if r["cost"] is not None)
    return {"requests": len(rows), "inputTokens": sum(r["in"] for r in rows), "outputTokens": sum(r["out"] for r in rows),
            "costUsd": round(cost, 6), "unpricedRequests": sum(1 for r in rows if r["cost"] is None)}


def _group(rows: list[dict], key) -> dict[str, list[dict]]:
    g: dict[str, list[dict]] = defaultdict(list)
    for r in rows:
        g[key(r)].append(r)
    return g


def report(user_id: str, is_admin: bool, days: int = 30, emails: Optional[dict] = None) -> dict:
    since = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat(timespec="seconds")
    rows = [r for r in _rows() if r["ts"] >= since]
    mine = [r for r in rows if r["userId"] == user_id]
    scope = rows if is_admin else mine
    out = {
        "days": days, "scope": "all" if is_admin else "me", "total": _agg(scope),
        "byModel": sorted(({"model": m, **_agg(v)} for m, v in _group(scope, lambda r: r["model"]).items()), key=lambda x: -x["costUsd"]),
        "byKind": sorted(({"kind": k, **_agg(v)} for k, v in _group(scope, lambda r: r["kind"]).items()), key=lambda x: -x["inputTokens"]),
        "byDay": [{"day": d, **_agg(v)} for d, v in sorted(_group(scope, lambda r: r["ts"][:10]).items())],
        "byChat": sorted(({"chatId": c, **_agg(v)} for c, v in _group([r for r in mine if r["chatId"]], lambda r: r["chatId"]).items()),
                         key=lambda x: -x["costUsd"])[:100],
        "pricedModels": sorted(PRICES),
    }
    if is_admin:
        emails = emails or {}
        out["byUser"] = sorted(({"userId": u, "email": emails.get(u, "(unknown)" if u else "(system)"), **_agg(v)}
                                for u, v in _group(rows, lambda r: r["userId"] or "").items()), key=lambda x: -x["costUsd"])
    return out
