import time
from typing import Any, Literal, Optional

from fastapi import APIRouter, Depends, FastAPI, File, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pydantic import BaseModel, Field, field_validator

from . import config, usage, users
from .errors import AppError
from .auth import current_user
from .ratelimit import rate_limit
from .services import ai, memory, moderation, pdf, rag
from .services.ai import sse

START = time.time()
if not config.API_KEY:
    print("WARNING: API_KEY is not set, so AI features will not work.")
app = FastAPI(title="AI Chat API", docs_url="/docs")

app.add_middleware(
    CORSMiddleware, allow_origins=[config.CORS_ORIGIN], allow_credentials=config.CORS_ORIGIN != "*",
    allow_methods=["*"], allow_headers=["*"],
)


def ok(data: Any = None, status: int = 200, **extra: Any) -> JSONResponse:
    body = {"success": True, **extra}
    if data is not None:
        body["data"] = data
    return JSONResponse(body, status_code=status)


def fail(message: str, status: int, **extra: Any) -> JSONResponse:
    return JSONResponse({"success": False, "error": message, **extra}, status_code=status)


# --- error handling: keep the {success:false,error} envelope the frontend expects ---
@app.exception_handler(AppError)
async def app_error(_: Request, e: AppError):
    resp = fail(e.message, e.status_code, **({"details": e.details} if e.details else {}))
    resp.headers.update(e.headers)
    return resp


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, e: RequestValidationError):
    details = [{"path": ".".join(str(p) for p in err["loc"][1:]), "message": err["msg"].removeprefix("Value error, ")} for err in e.errors()]
    return fail("Validation error", 400, details=details)


@app.exception_handler(Exception)
async def unhandled(_: Request, e: Exception):
    print(f"Unhandled error: {e!r}")
    extra = {"message": str(e)} if config.ENVIRONMENT == "development" else {}
    return fail("Internal server error", 500, **extra)


def require_api_key() -> None:
    if not config.API_KEY:
        raise AppError("API_KEY not configured", 500)


# --- request models ---
class _ModelChecked(BaseModel):
    model: str

    @field_validator("model")
    @classmethod
    def known_model(cls, v: str) -> str:
        if v not in config.AVAILABLE_MODELS:
            raise ValueError(f"Invalid model. Available: {', '.join(config.AVAILABLE_MODELS)}")
        return v


class GenerateRequest(_ModelChecked):
    prompt: str = Field(min_length=1, max_length=config.MAX_PROMPT_CHARS)
    method: Literal["generateText", "generateObject"]
    chatId: Optional[str] = Field(default=None, max_length=100)
    schema_: Optional[Any] = Field(default=None, alias="schema")


class StreamRequest(_ModelChecked):
    prompt: str = Field(min_length=1, max_length=config.MAX_PROMPT_CHARS)
    method: Literal["streamText", "streamObject"]
    chatId: Optional[str] = Field(default=None, max_length=100)
    schema_: Optional[Any] = Field(default=None, alias="schema")


class RAGRequest(BaseModel):
    query: str = Field(min_length=1, max_length=config.MAX_QUERY_CHARS)
    sessionId: Optional[str] = Field(default=None, max_length=100)
    documentIds: list[str] = Field(default=[], max_length=20)
    topK: Optional[int] = Field(default=None, ge=1, le=50)
    rerankTopK: Optional[int] = Field(default=None, ge=1, le=20)


class SessionCreate(BaseModel):
    title: Optional[str] = Field(default=None, max_length=200)
    documentIds: list[str] = Field(default=[], max_length=20)


class Credentials(BaseModel):
    email: str = Field(max_length=200)
    password: str = Field(min_length=1, max_length=200)
    name: str = Field(default="", max_length=100)


public = APIRouter(prefix="/api")  # no auth: sign-in screens
api = APIRouter(prefix="/api", dependencies=[Depends(current_user)])


@public.get("/auth/status")
def auth_status():
    return ok({"authRequired": True, "hasUsers": users.has_users(), "allowSignup": config.ALLOW_SIGNUP or not users.has_users()})


def _session_for(user: dict) -> JSONResponse:
    return ok({"token": users.make_token(user), "user": users.public(user)})


@public.post("/auth/signup", dependencies=[Depends(rate_limit("auth"))])
def signup(c: Credentials):
    return _session_for(users.create_user(c.email, c.password, c.name))


@public.post("/auth/login", dependencies=[Depends(rate_limit("auth"))])
def login(c: Credentials):
    return _session_for(users.authenticate(c.email, c.password))


class PasswordChange(BaseModel):
    currentPassword: str = Field(max_length=200)
    newPassword: str = Field(max_length=200)


@api.post("/auth/password", dependencies=[Depends(rate_limit("auth"))])
def change_password(c: PasswordChange, user: dict = Depends(current_user)):
    return _session_for(users.change_password(user, c.currentPassword, c.newPassword))


@api.get("/auth/me")
def me(user: dict = Depends(current_user)):
    return ok({"user": users.public(user)})


@api.get("/usage", dependencies=[Depends(rate_limit("read"))])
def get_usage(days: int = 30, user: dict = Depends(current_user)):
    emails = {u["id"]: u["email"] for u in users.list_users()}
    return ok(usage.report(user["id"], user["role"] == "admin", max(1, min(days, 365)), emails))


@api.get("/models", dependencies=[Depends(rate_limit("read"))])
def get_models():
    return ok({"models": config.AVAILABLE_MODELS, "defaultModel": config.DEFAULT_MODEL if config.DEFAULT_MODEL in config.AVAILABLE_MODELS else config.AVAILABLE_MODELS[0], "methods": config.GENERATE_METHODS + config.STREAM_METHODS})


@api.post("/generate", dependencies=[Depends(rate_limit("chat")), Depends(require_api_key)])
def generate(req: GenerateRequest, user: dict = Depends(current_user)):
    ctx = usage.Ctx(user["id"], req.chatId)
    moderation.check_input(req.prompt)
    if req.method == "generateObject" and req.schema_:
        return ok(ai.generate_object(req.prompt, req.model, req.schema_, ctx))
    return ok(ai.generate_text(req.prompt, req.model, ctx))  # no schema: plain text is the better answer


@api.post("/stream", dependencies=[Depends(rate_limit("chat")), Depends(require_api_key)])
def stream(req: StreamRequest, user: dict = Depends(current_user)):
    ctx = usage.Ctx(user["id"], req.chatId)
    moderation.check_input(req.prompt)
    def events():
        try:
            if req.method == "streamObject" and req.schema_:
                yield from ai.stream_object_events(req.prompt, req.model, req.schema_, ctx)
            else:
                yield from ai.stream_text_events(req.prompt, req.model, ctx)
        except Exception as e:  # headers are already sent, so errors travel inside the stream
            yield sse({"type": "error", "error": getattr(e, "message", None) or str(e)})

    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@api.post("/pdf/upload", dependencies=[Depends(rate_limit("upload")), Depends(require_api_key)])
def upload_pdf(pdf_file: UploadFile = File(alias="pdf"), user: dict = Depends(current_user)):
    if pdf_file.content_type != "application/pdf":
        raise AppError("Only PDF files are allowed", 400)
    data = pdf_file.file.read(config.MAX_UPLOAD_BYTES + 1)
    if not data:
        raise AppError("File buffer is empty", 400)
    if len(data) > config.MAX_UPLOAD_BYTES:
        raise AppError("File exceeds maximum allowed size of 50MB", 413)
    if not data.startswith(b"%PDF-"):  # the content-type header is client-controlled; check the bytes too
        raise AppError("That file is not a valid PDF", 400)

    doc = pdf.ingest_pdf(data, pdf_file.filename or "document.pdf", user["id"])
    return ok({"documentId": doc["id"], "name": doc["name"], "totalPages": doc["totalPages"], "chunksCount": len(doc["chunks"]), "isHRDocument": doc["isHRDocument"]})


@api.get("/pdf/documents", dependencies=[Depends(rate_limit("read")), Depends(require_api_key)])
def list_documents(user: dict = Depends(current_user)):
    return ok([pdf.summary(d) for d in pdf.list_documents(user["id"])])


@api.get("/pdf/documents/{doc_id}", dependencies=[Depends(rate_limit("read")), Depends(require_api_key)])
def get_document(doc_id: str, user: dict = Depends(current_user)):
    doc = pdf.load_document(doc_id, user["id"])
    if not doc:
        raise AppError("Document not found", 404)
    return ok(pdf.summary(doc))


@api.get("/pdf/documents/{doc_id}/file", dependencies=[Depends(rate_limit("read"))])
def document_file(doc_id: str, user: dict = Depends(current_user)):
    path = pdf.file_for(doc_id, user["id"])
    if not path:
        raise AppError("The original PDF isn't stored for this document (it was uploaded before file storage was added). Re-upload it to view pages.", 404)
    return FileResponse(path, media_type="application/pdf", headers={"Content-Disposition": "inline"})


@api.delete("/pdf/documents/{doc_id}", dependencies=[Depends(rate_limit("read")), Depends(require_api_key)])
def delete_document(doc_id: str, user: dict = Depends(current_user)):
    if not pdf.delete_document(doc_id, user["id"]):
        raise AppError("Document not found", 404)
    return ok(message="Document deleted successfully")


@api.post("/rag/query", dependencies=[Depends(rate_limit("rag")), Depends(require_api_key)])
def query_rag(req: RAGRequest, user: dict = Depends(current_user)):
    moderation.check_input(req.query)
    return ok(rag.process_query(user["id"], req.query, req.sessionId, req.documentIds, req.topK or 20, req.rerankTopK or 5))


@api.post("/rag/stream", dependencies=[Depends(rate_limit("rag")), Depends(require_api_key)])
def stream_rag(req: RAGRequest, user: dict = Depends(current_user)):
    moderation.check_input(req.query)
    def events():
        try:
            yield from rag.stream_query(user["id"], req.query, req.sessionId, req.documentIds, req.topK or 20, req.rerankTopK or 5)
        except Exception as e:
            yield sse({"type": "error", "error": getattr(e, "message", None) or str(e)})

    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@api.post("/sessions", dependencies=[Depends(rate_limit("read")), Depends(require_api_key)])
def create_session(req: SessionCreate, user: dict = Depends(current_user)):
    return ok(memory.create_session(user["id"], req.title, req.documentIds), status=201)


@api.get("/sessions", dependencies=[Depends(rate_limit("read")), Depends(require_api_key)])
def list_sessions(user: dict = Depends(current_user)):
    return ok(memory.list_sessions(user["id"]))


@api.get("/sessions/{session_id}", dependencies=[Depends(rate_limit("read")), Depends(require_api_key)])
def get_session(session_id: str, user: dict = Depends(current_user)):
    session = memory.get_session(user["id"], session_id)
    if not session:
        raise AppError("Session not found", 404)
    return ok(session)


@api.delete("/sessions/{session_id}", dependencies=[Depends(rate_limit("read")), Depends(require_api_key)])
def delete_session(session_id: str, user: dict = Depends(current_user)):
    if not memory.delete_session(user["id"], session_id):
        raise AppError("Session not found", 404)
    return ok(message="Session deleted successfully")


app.include_router(public)
app.include_router(api)


@app.get("/health")
def health():
    return ok({"status": "ok", "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "uptime": time.time() - START, "environment": config.ENVIRONMENT, "port": config.PORT})


@app.get("/")
def root():
    return ok({"endpoints": {"health": "GET /health", "models": "GET /api/models", "generate": "POST /api/generate", "stream": "POST /api/stream", "docs": "GET /docs"}}, message="FastAPI server")
