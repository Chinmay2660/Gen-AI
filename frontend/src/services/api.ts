import axios from 'axios'
import { Model, Method, ApiResponse, GenerateResponse, ModelsResponse } from '../types'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

export const getModels = async (): Promise<ModelsResponse> => {
  const response = await api.get<ApiResponse<ModelsResponse>>('/api/models')
  if (response.data.success && response.data.data) {
    return response.data.data
  }
  throw new Error('Failed to fetch models')
}

export const sendMessage = async (
  prompt: string,
  model: Model,
  method: Method
): Promise<ApiResponse<GenerateResponse>> => {
  const response = await api.post<ApiResponse<GenerateResponse>>('/api/generate', {
    prompt,
    model,
    method,
    ...(method === 'generateObject' && {
      schema: {
        tools: [],
        steps: [],
        ingredients: [],
        equipment: [],
        tips: [],
        notes: [],
        warnings: [],
      },
    }),
  })
  return response.data
}

export const streamMessage = async (
  prompt: string,
  model: Model,
  method: Method,
  onChunk: (chunk: string) => void,
  onComplete: (finalContent: string) => void
): Promise<void> => {
  console.log(`[Stream] Starting ${method} request to ${API_BASE_URL}/api/stream`)
  
  try {
    const response = await fetch(`${API_BASE_URL}/api/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        prompt,
        model,
        method,
        ...(method === 'streamObject' && {
          schema: {
            tools: [],
            steps: [],
            ingredients: [],
            equipment: [],
            tips: [],
            notes: [],
            warnings: [],
          },
        }),
      }),
    })

    console.log(`[Stream] Response status: ${response.status} ${response.statusText}`)
    console.log(`[Stream] Response headers:`, Object.fromEntries(response.headers.entries()))

    if (!response.ok) {
      const errorText = await response.text()
      console.error(`[Stream] Response error:`, errorText)
      throw new Error(`Failed to stream response: ${response.status} ${response.statusText}`)
    }

    const reader = response.body?.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let streamedContent = ''
    let hasReceivedDone = false

    if (!reader) {
      throw new Error('No reader available - response.body is null')
    }

    console.log(`[Stream] Reader obtained, starting to read stream...`)

    while (true) {
      const { done, value } = await reader.read()
      
      if (done) {
        console.log(`[Stream] Stream ended. Has received done: ${hasReceivedDone}, Content length: ${streamedContent.length}`)
        // If stream ended without a done event, complete with what we have
        if (!hasReceivedDone && streamedContent.length > 0) {
          console.log(`[Stream] Stream ended without done event, completing with streamed content`)
          onComplete(streamedContent)
        } else if (!hasReceivedDone) {
          throw new Error('Stream ended without receiving any data or done event')
        }
        break
      }

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        // Skip empty lines
        if (!line.trim()) continue
        
        if (line.startsWith('data: ')) {
          try {
            const jsonStr = line.slice(6).trim()
            if (!jsonStr) continue // Skip empty data lines
            
            const data = JSON.parse(jsonStr)
            
            if (data.type === 'text') {
              const chunk = data.chunk || ''
              if (chunk) {
                console.log('📝 [StreamText] Chunk received:', chunk.substring(0, 50) + (chunk.length > 50 ? '...' : ''))
                onChunk(chunk)
                streamedContent += chunk
              }
            } else if (data.type === 'partial') {
              console.log('📦 [StreamObject] Partial object chunk:', Object.keys(data.chunk || {}))
              // For partial objects, each chunk is a more complete version of the object
              // We should replace the content, not append, to avoid duplicates
              const chunk = JSON.stringify(data.chunk, null, 2)
              // For streamObject, we need to replace content, not append
              // We'll use a special marker to indicate this is a replacement
              onChunk(chunk)
              // Update streamedContent to the latest chunk (not append)
              streamedContent = chunk
            } else if (data.type === 'done') {
              hasReceivedDone = true
              console.log('✅ [Streaming Complete]', {
                method: data.text ? 'streamText' : 'streamObject',
                streamedLength: streamedContent.length,
                finalLength: data.text?.length || (data.object ? JSON.stringify(data.object).length : 0),
                usage: data.usage
              })
              // Use the streamed content we've built, not the final text from done event
              // The done event's text/object is the same as what we've already streamed
              // This prevents duplication
              onComplete(streamedContent || (data.text || JSON.stringify(data.object, null, 2)))
              return
            } else if (data.type === 'error') {
              console.error('❌ Stream error:', data.error)
              throw new Error(data.error || 'Unknown error from stream')
            }
          } catch (error) {
            console.error('Error parsing stream data:', error, 'Line:', line)
            // Continue processing other lines even if one fails
          }
        } else if (line.trim()) {
          // Log non-data lines for debugging
          console.log(`[Stream] Non-data line:`, line.substring(0, 100))
        }
      }
    }
  } catch (error) {
    console.error(`[Stream] Error in streamMessage:`, error)
    throw error
  }
}

