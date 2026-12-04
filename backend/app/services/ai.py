import json
from typing import Any, Iterator

from .. import usage
from .openai_client import get_client

OBJECT_SYSTEM = "Respond only with a single valid JSON object. No prose, no markdown fences."


def _usage(u: Any) -> dict | None:
    if not u:
        return None
    return {"inputTokens": u.prompt_tokens, "outputTokens": u.completion_tokens, "totalTokens": u.total_tokens}


def _object_messages(prompt: str, schema: Any) -> list[dict]:
    system = OBJECT_SYSTEM
    if schema:
        system += f" It must follow this JSON schema: {json.dumps(schema)}"
    return [{"role": "system", "content": system}, {"role": "user", "content": prompt}]


def generate_text(prompt: str, model: str, ctx=None) -> dict:
    r = get_client().chat.completions.create(model=model, messages=[{"role": "user", "content": prompt}])
    usage.record_openai(ctx, "chat", model, r.usage)
    return {
        "method": "generateText", "model": model,
        "text": r.choices[0].message.content or "",
        "usage": _usage(r.usage), "finishReason": r.choices[0].finish_reason,
    }


def generate_object(prompt: str, model: str, schema: Any, ctx=None) -> dict:
    r = get_client().chat.completions.create(
        model=model, messages=_object_messages(prompt, schema), response_format={"type": "json_object"}
    )
    usage.record_openai(ctx, "chat", model, r.usage)
    return {
        "method": "generateObject", "model": model,
        "object": json.loads(r.choices[0].message.content or "{}"),
        "usage": _usage(r.usage), "finishReason": r.choices[0].finish_reason,
    }


def _stream(model: str, messages: list[dict], ctx=None, **extra: Any) -> Iterator[tuple[str, Any]]:
    """Yields ("delta", text) for each token and finally ("usage", usage_dict)."""
    stream = get_client().chat.completions.create(
        model=model, messages=messages, stream=True, stream_options={"include_usage": True}, **extra
    )
    try:
        for event in stream:
            if event.choices and event.choices[0].delta.content:
                yield "delta", event.choices[0].delta.content
            if event.usage:
                usage.record_openai(ctx, "chat", model, event.usage)
                yield "usage", _usage(event.usage)
    finally:
        stream.close()  # stop button / dropped connection: stop generating (and billing) right away


def sse(payload: dict) -> str:
    return f"data: {json.dumps(payload)}\n\n"


def stream_text_events(prompt: str, model: str, ctx=None) -> Iterator[str]:
    text, usage = "", None
    for kind, value in _stream(model, [{"role": "user", "content": prompt}], ctx):
        if kind == "delta":
            text += value
            yield sse({"type": "text", "chunk": value})
        else:
            usage = value
    yield sse({"type": "done", "text": text, "usage": usage})


def stream_object_events(prompt: str, model: str, schema: Any, ctx=None) -> Iterator[str]:
    text, usage, last = "", None, None
    for kind, value in _stream(model, _object_messages(prompt, schema), ctx, response_format={"type": "json_object"}):
        if kind == "delta":
            text += value
            try:
                parsed = json.loads(text)
            except json.JSONDecodeError:
                continue  # partial JSON isn't parseable yet; wait for more tokens
            if parsed != last:
                last = parsed
                yield sse({"type": "partial", "chunk": parsed})
        else:
            usage = value
    yield sse({"type": "done", "object": last if last is not None else {}, "usage": usage})
