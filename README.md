# AI Chat Application

A full-stack AI chat application with Node.js + TypeScript backend and React + TypeScript frontend, featuring a ChatGPT-like interface.

## Project Structure

```
.
├── backend/                # Backend Node.js + TypeScript
│   ├── src/
│   │   ├── config/         # Configuration files
│   │   ├── controllers/    # Request handlers
│   │   ├── middleware/     # Express middleware
│   │   ├── routes/         # Route definitions
│   │   ├── services/       # Business logic services
│   │   ├── schemas/        # Validation schemas
│   │   ├── types/          # TypeScript types
│   │   └── index.ts        # Backend entry point
│   ├── package.json
│   └── tsconfig.json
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

2. Install dependencies:
```bash
npm install
```

3. Create a `.env` file in the backend directory:
```
API_KEY=your_openai_api_key_here
PORT=8000
NODE_ENV=development
```

4. Run the backend:
```bash
npm run dev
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
- ✅ RESTful API with Express
- ✅ TypeScript for type safety
- ✅ Zod validation schemas
- ✅ Production-ready structure (controllers, services, middleware)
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
- `POST /api/generate` - Generate text or object (generateText, generateObject)
- `POST /api/stream` - Stream text or object (streamText, streamObject)

## Usage

1. Start the backend server (port 8000)
2. Start the frontend (port 3000)
3. Open `http://localhost:3000` in your browser
4. Select a model and method from the sidebar
5. Start chatting!

