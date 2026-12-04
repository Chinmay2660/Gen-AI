import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

API_KEY = os.getenv("API_KEY", "")
PORT = int(os.getenv("PORT", "8000"))
ENVIRONMENT = os.getenv("APP_ENV") or os.getenv("NODE_ENV") or "development"
CORS_ORIGIN = os.getenv("CORS_ORIGIN", "http://localhost:3000")

# Same on-disk layout as the old Node backend, so existing documents and sessions keep working.
UPLOAD_DIR = BASE_DIR / "uploads"
SESSIONS_DIR = BASE_DIR / "sessions"

# First entry is the default for new chats. Verified against the account via the chat completions API;
# gpt-4 / gpt-4-turbo / gpt-3.5-turbo / gpt-4.1-nano are not offered: OpenAI has retired them (404).
AVAILABLE_MODELS = ["gpt-6.2-sol", "gpt-6.2-astra", "gpt-6.1-terra", "gpt-6-luna", "gpt-5.5", "gpt-5.4-mini", "gpt-5.4-nano", "gpt-5-mini", "gpt-5-nano", "gpt-4.1", "gpt-4.1-mini", "gpt-4o", "gpt-4o-mini"]
DEFAULT_MODEL = os.getenv("DEFAULT_MODEL", "gpt-4.1")  # preselected for new chats; must be in AVAILABLE_MODELS
GENERATE_METHODS = ["generateText", "generateObject"]
STREAM_METHODS = ["streamText", "streamObject"]
MAX_UPLOAD_BYTES = 50 * 1024 * 1024

# Input limits (cost and abuse guardrails)
MAX_PROMPT_CHARS = 20_000
MAX_QUERY_CHARS = 2_000

# Accounts. The first account created becomes the admin. Set ALLOW_SIGNUP=false once your users exist.
ALLOW_SIGNUP = os.getenv("ALLOW_SIGNUP", "true").lower() != "false"
TOKEN_TTL_DAYS = int(os.getenv("TOKEN_TTL_DAYS", "30"))
USERS_FILE = BASE_DIR / "users.json"
USAGE_FILE = BASE_DIR / "usage.jsonl"
SECRET_FILE = BASE_DIR / ".secret"

# Content moderation of user input via OpenAI's free moderation endpoint.
MODERATION_ENABLED = os.getenv("MODERATION", "on").lower() != "off"

# Rate limits: requests per minute per client.
RATE_LIMITS = {
    "chat": int(os.getenv("RATE_LIMIT_CHAT", "30")),
    "rag": int(os.getenv("RATE_LIMIT_RAG", "20")),
    "upload": int(os.getenv("RATE_LIMIT_UPLOAD", "5")),
    "read": int(os.getenv("RATE_LIMIT_READ", "120")),
    "auth": int(os.getenv("RATE_LIMIT_AUTH", "10")),
}

# OCR for scanned pages (uses a vision model; capped to bound cost).
OCR_MODEL = os.getenv("OCR_MODEL", "gpt-4o-mini")
OCR_MAX_PAGES = int(os.getenv("OCR_MAX_PAGES", "50"))

# Full-document summaries (map-reduce over the whole document, cached on the document)
SUMMARY_MAP_MODEL = os.getenv("SUMMARY_MAP_MODEL", "gpt-4o-mini")
SUMMARY_SECTION_CHARS = 14_000
SUMMARY_MAX_SECTIONS = 100
