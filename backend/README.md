# AI Chat Backend

Python + FastAPI API for the AI chat app: chat generation/streaming, PDF upload, and RAG over uploaded PDFs.

## Setup

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # then set API_KEY
```

## Run

```bash
python run.py          # http://localhost:8000, auto-reloads in development
```

Interactive API docs: http://localhost:8000/docs

## Environment

| Variable | Default | Purpose |
|---|---|---|
| `API_KEY` | – | OpenAI API key (required for AI features) |
| `PORT` | `8000` | Server port |
| `APP_ENV` | `development` | `development` enables auto-reload and detailed 500 errors |
| `CORS_ORIGIN` | `http://localhost:3000` | Allowed frontend origin |

## Layout

```
app/
├── main.py            # routes, validation, error envelope, CORS
├── config.py          # env + paths
├── store.py           # JSON file helpers (atomic writes)
└── services/
    ├── ai.py          # generate / stream via OpenAI
    ├── pdf.py         # parse (pypdf), chunk per page, embed, store
    ├── embeddings.py  # embeddings + cosine search (numpy)
    ├── rerank.py      # LLM reranking
    ├── guardrails.py  # "is this question about the PDFs?" check
    ├── rag.py         # retrieve → rerank → answer pipeline
    └── memory.py      # chat sessions + cross-session context
```

Documents are stored in `uploads/` and sessions in `sessions/` as JSON (same format as the previous Node backend).
