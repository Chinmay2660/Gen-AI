import base64
import io
import uuid
from concurrent.futures import ThreadPoolExecutor
from typing import Optional

from pypdf import PdfReader

from .. import config
from ..errors import AppError
from ..store import now_iso, read_json, write_json
from .. import usage
from . import embeddings
from .openai_client import get_client

CHUNK_SIZE = 2000  # characters per chunk
CHUNK_OVERLAP = 100
MIN_CHUNK = 50


def _doc_path(doc_id: str):
    # ids are generated server-side (uuid4); reject anything else so a crafted id can't escape UPLOAD_DIR.
    try:
        uuid.UUID(doc_id)
    except ValueError:
        raise AppError("Document not found", 404)
    return config.UPLOAD_DIR / f"{doc_id}.json"


def _split(text: str) -> list[str]:
    """Split one page into ~CHUNK_SIZE pieces, preferring sentence then word boundaries."""
    pieces, start, n = [], 0, len(text)
    while start < n:
        end = min(start + CHUNK_SIZE, n)
        if end < n:
            window = text[max(start, end - 300):end]
            cut = max(window.rfind(m) for m in (". ", ".\n", "! ", "? "))
            if cut > 0:
                end = end - len(window) + cut + 1
            else:
                space = text.rfind(" ", start + int(CHUNK_SIZE * 0.6), end)
                if space > 0:
                    end = space
        piece = text[start:end].strip()
        if len(piece) >= MIN_CHUNK:
            pieces.append(piece)
        if end >= n:
            break
        start = max(end - CHUNK_OVERLAP, start + CHUNK_SIZE // 2)
    return pieces


MIN_PAGE_TEXT = 20  # a page with less text than this is treated as scanned


def _ocr_page(pdfium_doc, index: int, ctx=None) -> str:
    """Render one page to an image and transcribe it with a vision model."""
    buf = io.BytesIO()
    pdfium_doc[index].render(scale=2).to_pil().convert("RGB").save(buf, format="PNG")
    image = base64.b64encode(buf.getvalue()).decode()
    r = get_client().chat.completions.create(
        model=config.OCR_MODEL,
        messages=[{"role": "user", "content": [
            {"type": "text", "text": "Transcribe all the text on this page exactly as written, in reading order. Return only the text. If the page has no text, return nothing."},
            {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{image}"}},
        ]}],
    )
    usage.record_openai(ctx, "ocr", config.OCR_MODEL, r.usage)
    return (r.choices[0].message.content or "").strip()


def _ocr_missing_pages(data: bytes, pages: list[str], ctx=None) -> int:
    """Fill in text for scanned pages in place. Returns how many pages were OCR'd."""
    scanned = [i for i, t in enumerate(pages) if len(t.strip()) < MIN_PAGE_TEXT][: config.OCR_MAX_PAGES]
    if not scanned:
        return 0
    import pypdfium2 as pdfium

    doc = pdfium.PdfDocument(data)

    def one(i: int) -> tuple[int, str]:
        try:
            return i, _ocr_page(doc, i, ctx)
        except Exception as e:  # one bad page shouldn't sink the upload
            print(f"OCR failed for page {i + 1}: {e!r}")
            return i, ""

    # pdfium isn't thread-safe, so render+OCR pages one at a time per document but overlap the network wait
    # across documents; for a single document this is sequential and simple.
    with ThreadPoolExecutor(max_workers=1) as pool:
        for i, text in pool.map(one, scanned):
            pages[i] = text
    return len(scanned)


def ingest_pdf(data: bytes, filename: str, owner: str) -> dict:
    """Parse -> chunk (with real page numbers) -> embed -> save. Returns the saved document."""
    try:
        reader = PdfReader(io.BytesIO(data))
        pages = [(p.extract_text() or "") for p in reader.pages]
    except Exception as e:
        raise AppError(f"Could not read this PDF: {e}", 400)

    ctx = usage.Ctx(user_id=owner)
    ocr_pages = _ocr_missing_pages(data, pages, ctx)

    doc_id = str(uuid.uuid4())
    chunks: list[dict] = []
    for page_no, text in enumerate(pages, start=1):
        for piece in _split(text):
            idx = len(chunks)
            chunks.append({
                "id": f"{doc_id}-chunk-{idx}", "content": piece, "pageNumber": page_no, "chunkIndex": idx,
                "metadata": {"documentId": doc_id, "documentName": filename},
            })
    if not chunks:
        raise AppError("No readable text found in this PDF, even after OCR.", 400)

    # If embedding fails the whole upload fails; nothing is saved, so no half-indexed documents.
    for chunk, vec in zip(chunks, embeddings.embed_texts([c["content"] for c in chunks], ctx)):
        chunk["embedding"] = vec

    doc = {"id": doc_id, "name": filename, "uploadedAt": now_iso(), "totalPages": len(pages), "chunks": chunks, "isHRDocument": False, "ocrPages": ocr_pages, "ownerId": owner}
    _file_path(doc_id).write_bytes(data)  # keep the original so citations can open it at the right page
    write_json(_doc_path(doc_id), doc)
    return doc


def _file_path(doc_id: str):
    return _doc_path(doc_id).with_suffix(".pdf")


def load_document(doc_id: str, owner: str) -> Optional[dict]:
    doc = read_json(_doc_path(doc_id))
    return doc if doc and doc.get("ownerId") == owner else None  # other users' documents look like they don't exist


def file_for(doc_id: str, owner: str):
    """Path of the stored original PDF, or None (older uploads, or not this user's)."""
    path = _file_path(doc_id)
    return path if load_document(doc_id, owner) and path.exists() else None


def list_documents(owner: str) -> list[dict]:
    if not config.UPLOAD_DIR.exists():
        return []
    docs = [read_json(p) for p in config.UPLOAD_DIR.glob("*.json")]
    return sorted((d for d in docs if d and d.get("ownerId") == owner), key=lambda d: d.get("uploadedAt", ""), reverse=True)


def delete_document(doc_id: str, owner: str) -> bool:
    if not load_document(doc_id, owner):
        return False
    _doc_path(doc_id).unlink()
    _file_path(doc_id).unlink(missing_ok=True)
    return True


def summary(doc: dict) -> dict:
    return {
        "id": doc["id"], "name": doc["name"], "uploadedAt": doc["uploadedAt"], "totalPages": doc["totalPages"],
        "chunksCount": len(doc.get("chunks", [])), "isHRDocument": doc.get("isHRDocument", False),
        "hasFile": _file_path(doc["id"]).exists(),
    }
