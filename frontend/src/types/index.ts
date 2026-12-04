export type Model = string // ids come from the backend's model list

export type Method = 'generateText' | 'generateObject' | 'streamText' | 'streamObject'

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
  error?: boolean
  status?: string // progress note shown while waiting (e.g. while summarizing a long document)
  citations?: import('./rag').Citation[]
}

export interface ApiResponse<T = any> {
  success: boolean
  data?: T
  error?: string
}

export interface GenerateResponse {
  method: string
  model: Model
  text?: string
  object?: any
  usage?: any
  finishReason?: string
}

export interface ModelsResponse {
  models: Model[]
  defaultModel: Model
  methods: Method[]
}

export interface Chat {
  id: string
  title: string
  messages: Message[]
  model: Model
  createdAt: Date
  updatedAt: Date
}

