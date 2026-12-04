from . import pdf


def check_query(owner: str, query: str, document_ids: list[str]) -> tuple[bool, str | None]:
    """Returns (allowed, refusal_message).

    Only checks that documents are selected and exist for this user. Whether the question is answerable from them
    is decided by the model (a keyword filter used to wrongly refuse valid questions like "Summarize the key points").
    """
    if not document_ids:
        return False, "No documents selected. Please upload and select PDF documents first to ask questions."
    existing = {d["id"] for d in pdf.list_documents(owner)}
    if not existing & set(document_ids):
        return False, "Selected documents not found. Please select valid PDF documents."
    return True, None
