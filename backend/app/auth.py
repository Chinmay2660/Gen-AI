from fastapi import Request

from . import users
from .errors import AppError


def current_user(request: Request) -> dict:
    header = request.headers.get("authorization", "")
    token = header[7:] if header.lower().startswith("bearer ") else ""
    claim = users.verify_token(token) if token else None
    user = users.get_user(claim[0]) if claim else None
    if not user or claim[1] != users._pv(user):
        raise AppError("Please sign in to continue.", 401)
    return user
