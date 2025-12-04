# How to Test Streaming

## Test streamText:
Try these prompts:
- "Write me a long story about a robot"
- "Explain quantum computing in detail"
- "Generate a detailed article about AI"

**Expected behavior:**
- Text appears word-by-word or chunk-by-chunk
- You see it typing in real-time
- Loading indicator shows while streaming

## Test streamObject:
Try these prompts:
- "Give me a recipe for chocolate cake with ingredients and steps"
- "Create a structured list of programming languages with their features"
- "Generate a JSON object with user data"

**Expected behavior:**
- JSON structure appears incrementally
- You see partial objects being built
- Final complete object at the end

## Debug in Browser Console:

Open DevTools (F12) → Console tab, you'll see:
- Stream chunks being received
- Final content when complete

## Check Network Tab:

1. Open DevTools (F12) → Network tab
2. Filter by "stream" or "api"
3. Send a message
4. Click on the `/api/stream` request
5. Check "Response" or "Preview" tab
6. You should see Server-Sent Events (SSE) format:
   ```
   data: {"type":"text","chunk":"Hello"}
   data: {"type":"text","chunk":" world"}
   data: {"type":"done","text":"Hello world"}
   ```

