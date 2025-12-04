export type Model = 'gpt-4o' | 'gpt-4-turbo' | 'gpt-3.5-turbo' | 'gpt-4' | 'gpt-4o-mini'

export type Method = 'generateText' | 'generateObject' | 'streamText' | 'streamObject'

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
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

