import re
import uuid
from typing import Optional

from .. import config, usage
from ..errors import AppError
from ..store import now_iso, read_json, write_json
from .openai_client import get_client

_SID = re.compile(r"^[A-Za-z0-9_-]{1,100}$")  # client-chosen chat ids are allowed, but never as paths


def _path(owner: str, session_id: str):
    if not _SID.match(session_id):
        raise AppError("Session not found", 404)
    return config.SESSIONS_DIR / f"{owner}__{session_id}.json"


def create_session(owner: str, title: Optional[str] = None, document_ids: Optional[list[str]] = None, session_id: Optional[str] = None) -> dict:
    now = now_iso()
    session = {"id": session_id or str(uuid.uuid4()), "ownerId": owner, "title": title or "New Session", "messages": [], "createdAt": now, "updatedAt": now, "documentIds": document_ids or []}
    save_session(owner, session)
    return session


def get_session(owner: str, session_id: str) -> Optional[dict]:
    try:
        return read_json(_path(owner, session_id))
    except AppError:
        return None


def get_or_create(owner: str, session_id: Optional[str], document_ids: list[str]) -> dict:
    if session_id and _SID.match(session_id):
        return get_session(owner, session_id) or create_session(owner, None, document_ids, session_id)
    return create_session(owner, None, document_ids)


def save_session(owner: str, session: dict) -> None:
    write_json(_path(owner, session["id"]), session)


def add_message(owner: str, session_id: str, message: dict, ctx=None) -> dict:
    session = get_session(owner, session_id)
    if not session:
        raise AppError(f"Session {session_id} not found", 404)
    session["messages"].append(message)
    session["updatedAt"] = now_iso()
    if len(session["messages"]) > 10 and not session.get("summary"):
        session["summary"] = _summarize(session, ctx)
    save_session(owner, session)
    return session


def history(owner: str, session_id: str, max_messages: int = 5) -> list[dict]:
    session = get_session(owner, session_id)
    return session["messages"][-max_messages:] if session else []


def _summarize(session: dict, ctx=None) -> str:
    text = "\n".join(f"{m['role']}: {m['content']}" for m in session["messages"])
    try:
        r = get_client().chat.completions.create(
            model="gpt-4o", temperature=0.3, max_tokens=150,
            messages=[
                {"role": "system", "content": "You are a conversation summarizer. Provide concise summaries."},
                {"role": "user", "content": f"Summarize the following conversation in 2-3 sentences, focusing on key topics and questions discussed:\n\n{text}\n\nSummary:"},
            ],
        )
        usage.record_openai(ctx, "summary", "gpt-4o", r.usage)
        return r.choices[0].message.content or ""
    except Exception:
        return ""  # a failed summary must never break the chat


def list_sessions(owner: str) -> list[dict]:
    if not config.SESSIONS_DIR.exists():
        return []
    sessions = [read_json(p) for p in config.SESSIONS_DIR.glob(f"{owner}__*.json")]
    return sorted((s for s in sessions if s), key=lambda s: s.get("updatedAt", ""), reverse=True)


def delete_session(owner: str, session_id: str) -> bool:
    path = _path(owner, session_id)
    if not path.exists():
        return False
    path.unlink()
    return True


def memory_context(owner: str, current_session_id: str, document_ids: list[str]) -> str:
    """Summaries/snippets from this user's earlier sessions that used the same documents."""
    parts = []
    for s in list_sessions(owner):
        if s["id"] == current_session_id or not s["messages"]:
            continue
        if not set(s.get("documentIds", [])) & set(document_ids):
            continue
        if s.get("summary"):
            parts.append(f"Previous session: {s['summary']}")
        else:
            recent = "\n".join(f"{m['role']}: {m['content'][:200]}" for m in s["messages"][-3:])
            parts.append(f"Previous session context:\n{recent}")
        if len(parts) >= 5:
            break
    return "\n\n".join(parts)
