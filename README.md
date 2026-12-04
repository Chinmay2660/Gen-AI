# AI Chat Application

A full-stack AI chat application with a Python + FastAPI backend and React + TypeScript frontend, featuring a ChatGPT-like interface.

## Project Structure

```
.
├── backend/                # Backend Python + FastAPI (see backend/README.md)
│   ├── app/                # routes, config, services (ai, pdf, rag, memory…)
│   ├── requirements.txt
│   └── run.py              # entry point
└── frontend/               # Frontend React + TypeScript
    ├── src/
    │   ├── components/     # React components
    │   ├── services/       # API services
    │   ├── types/          # TypeScript types
    │   └── App.tsx         # Main app component
    ├── package.json
    └── vite.config.ts
```

## Backend Setup

1. Navigate to backend directory:
```bash
cd backend
```

2. Create a virtualenv and install dependencies:
```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
```

3. Create a `.env` file in the backend directory (see `.env.example`):
```
API_KEY=your_openai_api_key_here
PORT=8000
APP_ENV=development
```

4. Run the backend:
```bash
python run.py
```

Backend will run on `http://localhost:8000`

## Frontend Setup

1. Navigate to frontend directory:
```bash
cd frontend
```

2. Install dependencies:
```bash
npm install
```

3. Run the frontend:
```bash
npm run dev
```

Frontend will run on `http://localhost:3000`

## Features

### Backend
- ✅ RESTful API with FastAPI (interactive docs at `/docs`)
- ✅ Pydantic request validation
- ✅ PDF upload with page-accurate chunking and RAG (scanned pages are OCR'd)
- ✅ Per-user accounts: separate documents, chats and sessions (first sign-up becomes admin; set `ALLOW_SIGNUP=false` afterwards)
- ✅ Stop button for streaming replies; edit / regenerate without duplicate sends
- ✅ Click a citation to read the source passage and open the original PDF at that page
- ✅ "Summarize" covers the whole document (map-reduce, cached), not just top excerpts
- ✅ Usage dashboard: tokens and estimated cost per chat, model and (admin) user. Add prices for new models via `PRICES_JSON`
- ✅ Support for 4 AI methods: generateText, generateObject, streamText, streamObject
- ✅ Multiple model support (GPT-4o, GPT-4, GPT-3.5-turbo, etc.)
- ✅ Error handling and CORS configuration

### Frontend
- ✅ ChatGPT-like UI/UX
- ✅ Real-time streaming support
- ✅ Model and method selection
- ✅ Responsive design
- ✅ TypeScript for type safety
- ✅ Modern React with hooks

## API Endpoints

- `GET /health` - Health check
- `GET /api/models` - Get available models and methods
- `POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/auth/me`, `GET /api/usage`, `GET /api/pdf/documents/{id}/file`
- `POST /api/generate` - Generate text or object (generateText, generateObject)
- `POST /api/stream` - Stream text or object (streamText, streamObject)

## Usage

1. Start the backend server (port 8000)
2. Start the frontend (port 3000)
3. Open `http://localhost:3000` in your browser
4. Select a model and method from the sidebar
5. Start chatting!

