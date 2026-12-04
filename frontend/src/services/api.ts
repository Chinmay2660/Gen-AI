import axios from 'axios'
import { Model, Method, ApiResponse, GenerateResponse, ModelsResponse } from '../types'
import { Document, RAGRequest, RAGResponse, Session } from '../types/rag'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'
const API_KEY = import.meta.env.VITE_API_KEY || ''

// ---- accounts: bearer token + user stored in localStorage ----
export interface User { id: string; email: string; name: string; role: 'admin' | 'user' }
const TOKEN_KEY = 'authToken'
const USER_KEY = 'authUser'
export const getToken = () => localStorage.getItem(TOKEN_KEY) || ''
export const getUser = (): User | null => { try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null') } catch { return null } }
const setSession = (token: string, user: User) => { localStorage.setItem(TOKEN_KEY, token); localStorage.setItem(USER_KEY, JSON.stringify(user)) }
const clearSession = () => { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY) }
export const logout = () => { clearSession(); window.dispatchEvent(new Event('auth:required')) }
const authHeaders = (): Record<string, string> => (getToken() ? { Authorization: `Bearer ${getToken()}` } : {})
// Any 401 means the token is missing, expired or revoked: tell the app to show the sign-in screen.
const notifyIfUnauthorized = (status?: number) => { if (status === 401) logout() }

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    ...(API_KEY && { 'x-api-key': API_KEY }),
  },
})
api.interceptors.request.use((cfg) => { Object.entries(authHeaders()).forEach(([k, v]) => cfg.headers.set(k, v)); return cfg })
api.interceptors.response.use((r) => r, (err) => { notifyIfUnauthorized(err?.response?.status); return Promise.reject(err) })

export const getAuthStatus = async (): Promise<{ hasUsers: boolean; allowSignup: boolean }> =>
  (await axios.get<ApiResponse<{ hasUsers: boolean; allowSignup: boolean }>>(`${API_BASE_URL}/api/auth/status`)).data.data!

const authCall = async (path: 'login' | 'signup', body: Record<string, string>): Promise<User> => {
  try {
    const r = await axios.post<ApiResponse<{ token: string; user: User }>>(`${API_BASE_URL}/api/auth/${path}`, body)
    setSession(r.data.data!.token, r.data.data!.user)
    return r.data.data!.user
  } catch (e: any) {
    throw new Error(e?.response?.data?.error || (e?.request ? 'Cannot reach the server.' : e.message))
  }
}
export const changePassword = async (currentPassword: string, newPassword: string): Promise<void> => {
  try {
    const r = await api.post<ApiResponse<{ token: string; user: User }>>('/api/auth/password', { currentPassword, newPassword })
    setSession(r.data.data!.token, r.data.data!.user)  // old tokens stop working, so keep the fresh one
  } catch (e: any) {
    throw new Error(e?.response?.data?.error || e.message)
  }
}
export const login = (email: string, password: string) => authCall('login', { email, password })
export const signup = (email: string, password: string, name: string) => authCall('signup', { email, password, name })

/** the signed-in user if the stored token is still valid, else null (does not trigger the 401 handler) */
export const fetchMe = async (): Promise<User | null> => {
  if (!getToken()) return null
  try {
    const r = await axios.get<ApiResponse<{ user: User }>>(`${API_BASE_URL}/api/auth/me`, { headers: authHeaders() })
    return r.data.data!.user
  } catch (e: any) {
    if (e?.response?.status === 401) { clearSession(); return null }
    throw e
  }
}

export interface UsageRow { requests: number; inputTokens: number; outputTokens: number; costUsd: number; unpricedRequests: number }
export interface UsageReport {
  days: number; scope: 'all' | 'me'; total: UsageRow; pricedModels: string[]
  byModel: (UsageRow & { model: string })[]
  byKind: (UsageRow & { kind: string })[]
  byDay: (UsageRow & { day: string })[]
  byChat: (UsageRow & { chatId: string })[]
  byUser?: (UsageRow & { userId: string; email: string })[]
}
export const getUsage = async (days = 30): Promise<UsageReport> => (await api.get<ApiResponse<UsageReport>>('/api/usage', { params: { days } })).data.data!

/** Downloads the stored PDF (needs the auth header, so an <iframe src> can't fetch it) and returns a blob URL. */
export const fetchDocumentFile = async (id: string): Promise<string> => {
  try {
    const r = await api.get(`/api/pdf/documents/${id}/file`, { responseType: 'blob' })
    return URL.createObjectURL(r.data)
  } catch (e: any) {
    let msg = 'Could not load the PDF.'
    try { msg = JSON.parse(await e.response.data.text()).error || msg } catch { /* keep default */ }
    throw new Error(msg)
  }
}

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
  onChunk: (chunk: string, replace?: boolean) => void,
  onComplete: (finalContent: string) => void,
  opts: { chatId?: string; signal?: AbortSignal } = {}
): Promise<void> => {
  
  try {
    const response = await fetch(`${API_BASE_URL}/api/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
      body: JSON.stringify({
        prompt,
        model,
        method,
        chatId: opts.chatId,
      }),
      signal: opts.signal,
    })

    if (!response.ok) {
      notifyIfUnauthorized(response.status)
      let message = `Failed to stream response (${response.status})`
      try { message = (await response.json()).error || message } catch { /* keep default */ }
      throw new Error(message)
    }

    const reader = response.body?.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let streamedContent = ''
    let hasReceivedDone = false
    let streamError: string | null = null

    if (!reader) {
      throw new Error('No reader available - response.body is null')
    }

    while (true) {
      const { done, value } = await reader.read()
      
      if (streamError) throw new Error(streamError)

      if (done) {
        // If stream ended without a done event, complete with what we have
        if (!hasReceivedDone && streamedContent.length > 0) {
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
                onChunk(chunk)
                streamedContent += chunk
              }
            } else if (data.type === 'partial') {
              // For partial objects, each chunk is a more complete version of the object
              // We should replace the content, not append, to avoid duplicates
              const chunk = JSON.stringify(data.chunk, null, 2)
              // For streamObject, we need to replace content, not append
              // We'll use a special marker to indicate this is a replacement
              onChunk(chunk, true)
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
              streamError = data.error || 'Unknown error from stream'
            }
          } catch (error) {
            console.error('Error parsing stream data:', error, 'Line:', line)
            // Continue processing other lines even if one fails
          }
        } else if (line.trim()) {
          // Log non-data lines for debugging
        }
      }
    }
  } catch (error) {
    console.error(`[Stream] Error in streamMessage:`, error)
    throw error
  }
}

// PDF Upload and Management - Using FormData (more memory efficient than base64)
export interface UploadOptions { onProgress?: (percent: number) => void; signal?: AbortSignal }

export const uploadPDF = async (file: File, opts: UploadOptions = {}): Promise<{ documentId: string; name: string; totalPages: number; chunksCount: number; isHRDocument?: boolean }> => {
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
          ...authHeaders(),
        },
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
        // Add timeout for large files (30 minutes for very large PDFs)
        timeout: 30 * 60 * 1000,
        signal: opts.signal,
        onUploadProgress: (e) => e.total && opts.onProgress?.(Math.round((e.loaded / e.total) * 100)),
      }
    )

    if (response.data.success && response.data.data) {
      return response.data.data
    }
    throw new Error(response.data.error || 'Failed to upload PDF')
  } catch (error: any) {
    if (axios.isCancel(error)) throw error
    notifyIfUnauthorized(error?.response?.status)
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

// Streams a RAG answer token by token; resolves with the final result (citations, sessionId).
export const streamRAG = async (request: RAGRequest, onChunk: (chunk: string) => void, opts: { signal?: AbortSignal; onStatus?: (message: string) => void } = {}): Promise<RAGResponse> => {
  const response = await fetch(`${API_BASE_URL}/api/rag/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(API_KEY && { 'x-api-key': API_KEY }), ...authHeaders() },
    body: JSON.stringify(request),
    signal: opts.signal,
  })
  if (!response.ok || !response.body) {
    notifyIfUnauthorized(response.status)
    let message = `Failed to get a response (${response.status})`
    try { message = (await response.json()).error || message } catch { /* keep default */ }
    throw new Error(message)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let final: RAGResponse | null = null
  let streamError: string | null = null

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() || ''
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue
      let data: any
      try { data = JSON.parse(line.slice(6)) } catch { continue }
      if (data.type === 'text') onChunk(data.chunk)
      else if (data.type === 'status') opts.onStatus?.(data.message)
      else if (data.type === 'done') final = data as RAGResponse
      else if (data.type === 'error') streamError = data.error || 'Unknown error from stream'
    }
    if (streamError) throw new Error(streamError)
  }
  if (!final) throw new Error('The response ended unexpectedly. Please try again.')
  return final
}
