# AI Chat Backend

Node.js + TypeScript backend API for AI chat application.

## Setup

1. Install dependencies:
```bash
npm install
```

2. Create a `.env` file in the backend directory:
```
API_KEY=your_openai_api_key_here
PORT=8000
NODE_ENV=development
CORS_ORIGIN=*
```

## Scripts

- `npm run dev` - Start development server with nodemon
- `npm run build` - Compile TypeScript to JavaScript
- `npm start` - Run the compiled JavaScript
- `npm run watch` - Watch mode for TypeScript compilation

## Project Structure

```
backend/
├── src/
│   ├── config/          # Configuration files
│   ├── controllers/      # Request handlers
│   ├── middleware/       # Express middleware
│   ├── routes/          # Route definitions
│   ├── services/        # Business logic services
│   ├── schemas/         # Validation schemas
│   ├── types/           # TypeScript types
│   └── index.ts         # Entry point
├── dist/                # Compiled JavaScript (generated)
├── package.json
└── tsconfig.json
```

## API Endpoints

- `GET /health` - Health check
- `GET /api/models` - Get available models and methods
- `POST /api/generate` - Generate text or object (generateText, generateObject)
- `POST /api/stream` - Stream text or object (streamText, streamObject)

## Running

```bash
npm run dev
```

Server will run on `http://localhost:8000`

