from openai import OpenAI

from .. import config
from ..errors import AppError

_client: OpenAI | None = None


def get_client() -> OpenAI:
    global _client
    if not config.API_KEY:
        raise AppError("API_KEY not configured", 500)
    if _client is None:
        _client = OpenAI(api_key=config.API_KEY)
    return _client
