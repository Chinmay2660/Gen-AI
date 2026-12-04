from .. import config
from ..errors import AppError
from .openai_client import get_client


def check_input(text: str) -> None:
    """Block flagged user input. Fails open if the moderation service itself is unavailable."""
    if not config.MODERATION_ENABLED or not text.strip():
        return
    try:
        result = get_client().moderations.create(model="omni-moderation-latest", input=text).results[0]
    except Exception as e:
        print(f"Moderation unavailable, allowing request: {e!r}")
        return
    if result.flagged:
        cats = sorted({k.replace("_", " ").replace("/", " ") for k, v in result.categories.model_dump().items() if v})
        raise AppError(f"Your message was blocked by content moderation ({', '.join(cats) or 'policy violation'}). Please rephrase.", 400)
