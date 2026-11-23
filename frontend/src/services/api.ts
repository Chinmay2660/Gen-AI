import axios from 'axios'
import { Model, Method, ApiResponse, GenerateResponse, ModelsResponse } from '../types'
import { Document, RAGRequest, RAGResponse, Session } from '../types/rag'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'
const API_KEY = import.meta.env.VITE_API_KEY || ''

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    ...(API_KEY && { 'x-api-key': API_KEY }),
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

// PDF Upload and Management - Using FormData (more memory efficient than base64)
export const uploadPDF = async (file: File): Promise<{ documentId: string; name: string; totalPages: number; chunksCount: number; isHRDocument?: boolean }> => {
  // Validate file
  if (!file || !(file instanceof File)) {
    throw new Error('Invalid file object')
  }

  if (file.size === 0) {
    throw new Error('File is empty')
  }

  // Validate file size (50MB limit)
  const maxSize = 50 * 1024 * 1024 // 50MB
  if (file.size > maxSize) {
    throw new Error(`File size (${(file.size / 1024 / 1024).toFixed(2)}MB) exceeds maximum allowed size of 50MB`)
  }

  console.log('Uploading file:', {
    fileName: file.name,
    fileSize: file.size,
    fileSizeMB: (file.size / 1024 / 1024).toFixed(2),
    fileType: file.type,
  })

  // Use FormData for efficient file upload (no base64 encoding overhead)
  const formData = new FormData()
  formData.append('pdf', file)

  try {
    // Use axios directly to avoid default Content-Type header
    // Axios will automatically set multipart/form-data with boundary
    const response = await axios.post<ApiResponse<{ documentId: string; name: string; totalPages: number; chunksCount: number; isHRDocument?: boolean }>>(
      `${API_BASE_URL}/api/pdf/upload`,
      formData,
      {
        headers: {
          // Don't set Content-Type - axios will set it automatically with boundary for FormData
          ...(API_KEY && { 'x-api-key': API_KEY }),
        },
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
        // Add timeout for large files (30 minutes for very large PDFs)
        timeout: 30 * 60 * 1000,
      }
    )

    if (response.data.success && response.data.data) {
      return response.data.data
    }
    throw new Error(response.data.error || 'Failed to upload PDF')
  } catch (error: any) {
    console.error('Upload error:', error)
    if (error.response) {
      // Server responded with error
      throw new Error(error.response.data?.error || error.response.statusText || 'Failed to upload PDF')
    } else if (error.request) {
      // Request made but no response
      throw new Error('No response from server. Please check if backend is running.')
    } else if (error.code === 'ECONNABORTED') {
      throw new Error('Upload timeout. The PDF is very large and taking longer than expected (over 30 minutes). Please try again or use a smaller file.')
    } else {
      // Error setting up request
      throw new Error(error.message || 'Failed to upload PDF')
    }
  }
}

export const listDocuments = async (): Promise<Document[]> => {
  const response = await api.get<ApiResponse<Document[]>>('/api/pdf/documents')
  if (response.data.success && response.data.data) {
    return response.data.data
  }
  throw new Error(response.data.error || 'Failed to list documents')
}

export const getDocument = async (id: string): Promise<Document> => {
  const response = await api.get<ApiResponse<Document>>(`/api/pdf/documents/${id}`)
  if (response.data.success && response.data.data) {
    return response.data.data
  }
  throw new Error(response.data.error || 'Failed to get document')
}

export const deleteDocument = async (id: string): Promise<void> => {
  const response = await api.delete<ApiResponse>(`/api/pdf/documents/${id}`)
  
  if (!response.data.success) {
    throw new Error(response.data.error || 'Failed to delete document')
  }
}

// RAG Query
export const queryRAG = async (request: RAGRequest): Promise<RAGResponse> => {
  const response = await api.post<ApiResponse<RAGResponse>>('/api/rag/query', request)
  if (response.data.success && response.data.data) {
    return response.data.data
  }
  throw new Error(response.data.error || 'Failed to query RAG')
}

// Session Management
export const createSession = async (title?: string, documentIds: string[] = []): Promise<Session> => {
  const response = await api.post<ApiResponse<Session>>('/api/sessions', { title, documentIds })
  if (response.data.success && response.data.data) {
    return response.data.data
  }
  throw new Error(response.data.error || 'Failed to create session')
}

export const listSessions = async (): Promise<Session[]> => {
  const response = await api.get<ApiResponse<Session[]>>('/api/sessions')
  if (response.data.success && response.data.data) {
    return response.data.data
  }
  throw new Error(response.data.error || 'Failed to list sessions')
}

export const getSession = async (id: string): Promise<Session> => {
  const response = await api.get<ApiResponse<Session>>(`/api/sessions/${id}`)
  if (response.data.success && response.data.data) {
    return response.data.data
  }
  throw new Error(response.data.error || 'Failed to get session')
}

export const deleteSession = async (id: string): Promise<void> => {
  const response = await api.delete<ApiResponse>(`/api/sessions/${id}`)
  if (!response.data.success) {
    throw new Error(response.data.error || 'Failed to delete session')
  }
}

// Local PDF Management
export interface LocalPDF {
  path: string
  name: string
  size: number
}

export const scanLocalPDFs = async (): Promise<LocalPDF[]> => {
  const response = await api.get<ApiResponse<LocalPDF[]>>('/api/pdf/local/scan')
  if (response.data.success && response.data.data) {
    return response.data.data
  }
  throw new Error(response.data.error || 'Failed to scan local PDFs')
}

export const processLocalPDF = async (filePath: string): Promise<{ documentId: string; name: string; totalPages: number; chunksCount: number; isHRDocument?: boolean }> => {
  try {
    const response = await api.post<ApiResponse<{ documentId: string; name: string; totalPages: number; chunksCount: number; isHRDocument?: boolean }>>('/api/pdf/local/process', {
      filePath,
    }, {
      // Add timeout for large PDFs (30 minutes)
      timeout: 30 * 60 * 1000,
    })
    if (response.data.success && response.data.data) {
      return response.data.data
    }
    throw new Error(response.data.error || 'Failed to process local PDF')
  } catch (error: any) {
    console.error('Process local PDF error:', error)
    if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
      throw new Error('Processing timeout. The PDF is very large and taking longer than expected (over 30 minutes). Please try again or use a smaller file.')
    } else if (error.response) {
      // Server responded with error
      throw new Error(error.response.data?.error || 'Failed to process local PDF')
    } else if (error.request) {
      // Request made but no response
      throw new Error('No response from server. Please check if backend is running.')
    } else {
      // Error setting up request
      throw new Error(error.message || 'Failed to process local PDF')
    }
  }
}
