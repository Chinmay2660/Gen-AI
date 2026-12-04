"""Accounts: scrypt password hashes in users.json and signed, expiring bearer tokens (no extra dependencies)."""
import base64
import hashlib
import hmac
import json
import re
import secrets
import threading
import time
import uuid
from typing import Optional

from . import config
from .errors import AppError
from .store import now_iso, read_json, write_json

_lock = threading.Lock()
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _secret() -> bytes:
    if config.SECRET_FILE.exists():
        return config.SECRET_FILE.read_bytes()
    key = secrets.token_bytes(32)
    config.SECRET_FILE.write_bytes(key)
    config.SECRET_FILE.chmod(0o600)
    return key


def _load() -> list[dict]:
    return read_json(config.USERS_FILE) or []


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    h = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return f"scrypt${salt.hex()}${h.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, salt, h = stored.split("$")
        calc = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1, dklen=32)
        return hmac.compare_digest(calc, bytes.fromhex(h))
    except ValueError:
        return False


def public(user: dict) -> dict:
    return {"id": user["id"], "email": user["email"], "name": user["name"], "role": user["role"]}


def has_users() -> bool:
    return bool(_load())


def create_user(email: str, password: str, name: str = "") -> dict:
    email = email.strip().lower()
    if not EMAIL_RE.match(email):
        raise AppError("Enter a valid email address.", 400)
    if len(password) < 8:
        raise AppError("Password must be at least 8 characters.", 400)
    with _lock:
        users = _load()
        if users and not config.ALLOW_SIGNUP:
            raise AppError("Sign-ups are disabled. Ask the administrator for an account.", 403)
        if any(u["email"] == email for u in users):
            raise AppError("An account with this email already exists.", 409)
        user = {"id": str(uuid.uuid4()), "email": email, "name": name.strip() or email.split("@")[0],
                "passwordHash": hash_password(password), "role": "admin" if not users else "user", "createdAt": now_iso()}
        write_json(config.USERS_FILE, users + [user])
    if user["role"] == "admin":
        _adopt_legacy_documents(user["id"])
    return user


def authenticate(email: str, password: str) -> dict:
    email = email.strip().lower()
    user = next((u for u in _load() if u["email"] == email), None)
    # Verify against a dummy hash when the user doesn't exist so response time doesn't reveal which emails are registered.
    ok = verify_password(password, user["passwordHash"] if user else "scrypt$00$00")
    if not user or not ok:
        raise AppError("Incorrect email or password.", 401)
    return user


def get_user(user_id: str) -> Optional[dict]:
    return next((u for u in _load() if u["id"] == user_id), None)


def list_users() -> list[dict]:
    return [public(u) for u in _load()]


def _pv(user: dict) -> str:
    return user["passwordHash"][-12:]  # tokens die when the password changes


def make_token(user: dict) -> str:
    payload = base64.urlsafe_b64encode(json.dumps({"uid": user["id"], "pv": _pv(user), "exp": int(time.time()) + config.TOKEN_TTL_DAYS * 86400}).encode()).decode()
    sig = hmac.new(_secret(), payload.encode(), hashlib.sha256).hexdigest()
    return f"{payload}.{sig}"


def verify_token(token: str) -> Optional[tuple[str, str]]:
    try:
        payload, sig = token.rsplit(".", 1)
        if not hmac.compare_digest(sig, hmac.new(_secret(), payload.encode(), hashlib.sha256).hexdigest()):
            return None
        data = json.loads(base64.urlsafe_b64decode(payload))
        return (data["uid"], data["pv"]) if data["exp"] > time.time() else None
    except (ValueError, KeyError):
        return None


def set_password(user_id: str, new_password: str) -> dict:
    if len(new_password) < 8:
        raise AppError("Password must be at least 8 characters.", 400)
    with _lock:
        all_users = _load()
        user = next((u for u in all_users if u["id"] == user_id), None)
        if not user:
            raise AppError("User not found", 404)
        user["passwordHash"] = hash_password(new_password)
        write_json(config.USERS_FILE, all_users)
    return user


def change_password(user: dict, old: str, new: str) -> dict:
    if not verify_password(old, user["passwordHash"]):
        raise AppError("Current password is incorrect.", 400)
    return set_password(user["id"], new)


def _adopt_legacy_documents(admin_id: str) -> None:
    """Documents uploaded before accounts existed belong to the first (admin) account."""
    for path in config.UPLOAD_DIR.glob("*.json") if config.UPLOAD_DIR.exists() else []:
        doc = read_json(path)
        if doc and not doc.get("ownerId"):
            doc["ownerId"] = admin_id
            write_json(path, doc)


if __name__ == "__main__":  # forgotten password: python -m app.users reset someone@example.com
    import getpass
    import sys

    if len(sys.argv) != 3 or sys.argv[1] != "reset":
        sys.exit("usage: python -m app.users reset <email>")
    u = next((x for x in _load() if x["email"] == sys.argv[2].strip().lower()), None)
    if not u:
        sys.exit("No account with that email.")
    pw = getpass.getpass("New password: ")
    if pw != getpass.getpass("Repeat: "):
        sys.exit("Passwords differ.")
    set_password(u["id"], pw)
    print("Password updated. Existing sign-ins for that account are now logged out.")
