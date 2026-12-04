import json
import re

from .. import usage
from .openai_client import get_client


def _citation(chunk: dict, score: float) -> dict:
    meta = chunk.get("metadata") or {}
    c = {"documentId": meta.get("documentId"), "documentName": meta.get("documentName"), "pageNumber": chunk["pageNumber"], "chunkIndex": chunk["chunkIndex"], "content": chunk["content"], "relevanceScore": score}
    if meta.get("section"):
        c["section"] = meta["section"]
    if meta.get("clause"):
        c["clause"] = meta["clause"]
    return c


def _parse_scores(content: str) -> list[float]:
    try:
        parsed = json.loads(content)
        if isinstance(parsed, list):
            return [float(x) for x in parsed]
        if isinstance(parsed, dict):
            vals = parsed.get("scores") or list(parsed.values())
            return [float(x) for x in vals]
    except (ValueError, TypeError):
        pass
    return [float(n) for n in re.findall(r"\d*\.?\d+", content) if 0 <= float(n) <= 1]


def rerank(query: str, scored: list[tuple[dict, float]], top_k: int = 5, ctx=None) -> list[dict]:
    """Ask the model to score each candidate; fall back to the vector scores on any failure."""
    if len(scored) <= top_k:
        return [_citation(c, s) for c, s in scored]

    listing = "\n\n".join(f"[{i}] Page {c['pageNumber']}: {c['content'][:500]}..." for i, (c, _) in enumerate(scored))
    prompt = (
        "You are a relevance scorer. Given a query and a list of document chunks, score each chunk's relevance "
        f'to the query from 0.0 to 1.0.\n\nQuery: "{query}"\n\nChunks:\n{listing}\n\n'
        "Return a JSON array of scores in the same order as the chunks. Only return the JSON array."
    )
    try:
        r = get_client().chat.completions.create(
            model="gpt-4o", temperature=0.1,
            messages=[
                {"role": "system", "content": "You are a relevance scoring system. Return only a JSON array of numbers between 0.0 and 1.0."},
                {"role": "user", "content": prompt},
            ],
        )
        usage.record_openai(ctx, "rerank", "gpt-4o", r.usage)
        scores = _parse_scores(r.choices[0].message.content or "[]")
        if len(scores) != len(scored):
            scores = [s for _, s in scored]
    except Exception:
        scores = [s for _, s in scored]

    ranked = sorted(zip((c for c, _ in scored), scores), key=lambda x: x[1], reverse=True)[:top_k]
    return [_citation(c, s) for c, s in ranked]
