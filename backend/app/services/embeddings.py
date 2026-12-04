import numpy as np

from .. import usage
from .openai_client import get_client

EMBEDDING_MODEL = "text-embedding-3-small"
BATCH_SIZE = 64


def embed_texts(texts: list[str], ctx=None) -> list[list[float]]:
    out: list[list[float]] = []
    for i in range(0, len(texts), BATCH_SIZE):
        r = get_client().embeddings.create(model=EMBEDDING_MODEL, input=texts[i:i + BATCH_SIZE])
        usage.record_openai(ctx, "embedding", EMBEDDING_MODEL, r.usage)
        out.extend(d.embedding for d in r.data)
    return out


def embed_query(query: str, ctx=None) -> list[float]:
    return embed_texts([query], ctx)[0]


def top_k_similar(query_vec: list[float], chunks: list[dict], k: int) -> list[tuple[dict, float]]:
    """Cosine similarity over all chunks that have an embedding."""
    usable = [c for c in chunks if c.get("embedding")]
    if not usable:
        return []
    m = np.array([c["embedding"] for c in usable], dtype=np.float32)
    q = np.array(query_vec, dtype=np.float32)
    denom = np.linalg.norm(m, axis=1) * np.linalg.norm(q)
    scores = np.divide(m @ q, denom, out=np.zeros(len(usable), dtype=np.float32), where=denom != 0)
    order = np.argsort(-scores)[:k]
    return [(usable[i], float(scores[i])) for i in order]
