import { useState, useRef, useEffect } from 'react'
import ChatMessage from './components/ChatMessage'
import ChatInput from './components/ChatInput'
import Sidebar from './components/Sidebar'
import { Message, Model, Chat } from './types'
import { streamMessage, getModels } from './services/api'
import { selectMethod } from './utils/methodSelector'
import './App.css'

function App() {
  const [chats, setChats] = useState<Chat[]>([])
  const [currentChatId, setCurrentChatId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [showSidebar, setShowSidebar] = useState(false)
  const [availableModels, setAvailableModels] = useState<Model[]>([])
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const processingRef = useRef<string | null>(null) // Track currently processing message ID

  const currentChat = chats.find(chat => chat.id === currentChatId)
  // Deduplicate messages by ID to prevent rendering duplicates
  const messages = (currentChat?.messages || []).filter((msg, index, self) => 
    index === self.findIndex(m => m.id === msg.id)
  )
  const currentModel = currentChat?.model || 'gpt-4o'

  // Fetch models from backend on mount
  useEffect(() => {
    const fetchModels = async () => {
      try {
        const data = await getModels()
        setAvailableModels(data.models)
      } catch (error) {
        console.error('Failed to fetch models:', error)
        setAvailableModels(['gpt-4o', 'gpt-4-turbo', 'gpt-3.5-turbo', 'gpt-4', 'gpt-4o-mini'])
      }
    }
    fetchModels()
  }, [])

  // Load chats from localStorage on mount
  useEffect(() => {
    if (availableModels.length === 0) return // Wait for models to load
    
    const savedChats = localStorage.getItem('chats')
    if (savedChats) {
      const defaultModel = availableModels.length > 0 ? availableModels[0] : 'gpt-4o'
      const parsed = JSON.parse(savedChats).map((chat: any) => ({
        ...chat,
        model: chat.model || defaultModel, // Add model if missing
        messages: chat.messages.map((msg: any) => ({
          ...msg,
          timestamp: new Date(msg.timestamp)
        })),
        createdAt: new Date(chat.createdAt),
        updatedAt: new Date(chat.updatedAt)
      }))
      setChats(parsed)
      if (parsed.length > 0 && !currentChatId) {
        setCurrentChatId(parsed[0].id)
      }
    } else {
      // Create initial chat if none exist
      const defaultModel = availableModels.length > 0 ? availableModels[0] : 'gpt-4o'
      const initialChat: Chat = {
        id: Date.now().toString(),
        title: 'New Chat',
        messages: [],
        model: defaultModel,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      setChats([initialChat])
      setCurrentChatId(initialChat.id)
    }
  }, [availableModels, currentChatId])

  // Save chats to localStorage whenever chats change
  useEffect(() => {
    if (chats.length > 0) {
      localStorage.setItem('chats', JSON.stringify(chats))
    }
  }, [chats])

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const handleSendMessage = async (content: string) => {
    if (!content.trim() || isLoading) return
    
    // Prevent duplicate processing (React Strict Mode protection)
    // Use content hash to identify duplicate requests
    const contentHash = `${content.trim().substring(0, 50)}-${Date.now()}`
    if (processingRef.current) {
      console.log('[Duplicate Prevention] Already processing a request, ignoring duplicate')
      return
    }
    processingRef.current = contentHash
    
    // Ensure we have a current chat
    let chatId = currentChatId
    if (!chatId || chats.length === 0) {
      const defaultModel = availableModels.length > 0 ? availableModels[0] : 'gpt-4o'
      const newChat: Chat = {
        id: Date.now().toString(),
        title: 'New Chat',
        messages: [],
        model: defaultModel,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      setChats([newChat])
      setCurrentChatId(newChat.id)
      chatId = newChat.id
    }

    // Get model from current chat
    const chatModel = chats.find(c => c.id === chatId)?.model || currentModel

    // AI automatically selects the best method based on prompt
    const selectedMethod = selectMethod(content)
    console.log('🤖 Selected method:', selectedMethod, 'for prompt:', content.substring(0, 50) + '...')

    const userMessageId = `${Date.now()}-user-${Math.random().toString(36).substr(2, 9)}`
    const userMessage: Message = {
      id: userMessageId,
      role: 'user',
      content,
      timestamp: new Date(),
    }

    // Update chat with user message - check for duplicates
    setChats(prev => prev.map(chat => {
      if (chat.id === chatId) {
        // Check if this exact user message already exists
        const existingMsg = chat.messages.find(msg => msg.id === userMessageId)
        if (existingMsg) {
          return chat
        }
        return { ...chat, messages: [...chat.messages, userMessage], updatedAt: new Date() }
      }
      return chat
    }))

    setIsLoading(true)

    // Generate unique ID for assistant message
    const assistantMessageId = `${Date.now()}-assistant-${Math.random().toString(36).substr(2, 9)}`
    const assistantMessage: Message = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      timestamp: new Date(),
    }

    // Add placeholder assistant message - check if it doesn't already exist
    setChats(prev => prev.map(chat => {
      if (chat.id === chatId) {
        // Check if this exact assistant message already exists
        const existingMsg = chat.messages.find(msg => msg.id === assistantMessageId)
        if (existingMsg) {
          return chat
        }
        // Also check if there's already an empty assistant message at the end
        const lastMessage = chat.messages[chat.messages.length - 1]
        if (lastMessage && lastMessage.role === 'assistant' && lastMessage.content === '') {
          // Reuse existing empty assistant message instead of creating new one
          return chat
        }
        return { ...chat, messages: [...chat.messages, assistantMessage], updatedAt: new Date() }
      }
      return chat
    }))

    try {
      console.log(`[Method Selection] Using method: ${selectedMethod} for prompt: "${content.substring(0, 50)}..."`)
      
      // All methods are now streaming (streamText or streamObject)
      if (selectedMethod === 'streamText' || selectedMethod === 'streamObject') {
        console.log(`[Streaming] Starting ${selectedMethod}...`)
        let chunkCount = 0
        
        try {
          await streamMessage(
            content,
            chatModel,
            selectedMethod,
            (chunk: string) => {
              chunkCount++
              if (chunkCount % 10 === 0) {
                console.log(`[Streaming] Received ${chunkCount} chunks so far...`)
              }
              setChats(prev => prev.map(chat => {
                if (chat.id === chatId) {
                  const updated = [...chat.messages]
                  // Find the specific assistant message by ID
                  const assistantMsgIndex = updated.findIndex(msg => msg.id === assistantMessageId)
                  if (assistantMsgIndex !== -1) {
                    const assistantMsg = updated[assistantMsgIndex]
                    if (assistantMsg) {
                      // For streamObject, partial chunks replace the content (they're incremental updates)
                      // For streamText, chunks are appended
                      if (selectedMethod === 'streamObject') {
                        // Replace content with latest partial object
                        updated[assistantMsgIndex] = {
                          ...assistantMsg,
                          content: chunk
                        }
                      } else {
                        // For streamText, append chunks (prevent duplicates)
                        if (!assistantMsg.content.endsWith(chunk)) {
                          updated[assistantMsgIndex] = {
                            ...assistantMsg,
                            content: assistantMsg.content + chunk
                          }
                        }
                      }
                    }
                  }
                  return { ...chat, messages: updated, updatedAt: new Date() }
                }
                return chat
              }))
            },
            (finalContent: string) => {
              console.log(`[Streaming] Complete! Total chunks: ${chunkCount}, Final length: ${finalContent.length} chars`)
              // Don't update content here - it's already been built from chunks during streaming
              // The finalContent parameter is just for logging/confirmation
              // Content is already set from the chunks we received, so no need to replace it
              setIsLoading(false)
              processingRef.current = null // Clear processing flag
            }
          )
        } catch (streamError: any) {
          console.error(`[Streaming] Error in ${selectedMethod}:`, streamError)
          setIsLoading(false)
          processingRef.current = null
          // Update the message with error
          setChats(prev => prev.map(chat => {
            if (chat.id === chatId) {
              const updated = [...chat.messages]
              const assistantMsgIndex = updated.findIndex(msg => msg.id === assistantMessageId)
              if (assistantMsgIndex !== -1) {
                updated[assistantMsgIndex] = {
                  ...updated[assistantMsgIndex],
                  content: `Error: ${streamError.message || 'Failed to stream response'}`
                }
              }
              return { ...chat, messages: updated, updatedAt: new Date() }
            }
            return chat
          }))
          // Re-throw to be caught by outer catch block
          throw streamError
        }
      }
    } catch (error: any) {
      console.error(`[Error] ${selectedMethod} failed:`, error)
      setChats(prev => prev.map(chat => {
        if (chat.id === chatId) {
          const updated = [...chat.messages]
          // Find the specific assistant message by ID
          const assistantMsgIndex = updated.findIndex(msg => msg.id === assistantMessageId)
          if (assistantMsgIndex !== -1) {
            updated[assistantMsgIndex] = {
              ...updated[assistantMsgIndex],
              content: `Error: ${error.message || 'Failed to get response'}`
            }
          }
          return { ...chat, messages: updated, updatedAt: new Date() }
        }
          return chat
        }))
      setIsLoading(false)
      processingRef.current = null // Clear processing flag
    }
  }

  const handleNewChat = () => {
    const defaultModel = availableModels.length > 0 ? availableModels[0] : 'gpt-4o'
    const newChat: Chat = {
      id: Date.now().toString(),
      title: 'New Chat',
      messages: [],
      model: defaultModel,
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    setChats(prev => [newChat, ...prev])
    setCurrentChatId(newChat.id)
  }

  const handleModelChange = (model: Model) => {
    if (currentChatId) {
      setChats(prev => prev.map(chat => 
        chat.id === currentChatId ? { ...chat, model } : chat
      ))
    }
  }

  const handleDeleteChat = (chatId: string) => {
    console.log('[Delete Chat] Deleting chat:', chatId)
    setChats(prev => {
      const filtered = prev.filter(chat => chat.id !== chatId)
      if (currentChatId === chatId) {
        setCurrentChatId(filtered.length > 0 ? filtered[0].id : null)
      }
      return filtered
    })
  }

  const handleSelectChat = (chatId: string) => {
    setCurrentChatId(chatId)
    setShowSidebar(false)
  }

  // Update chat title based on first user message
  useEffect(() => {
    if (currentChat && currentChat.messages.length > 0 && currentChat.title === 'New Chat') {
      const firstUserMessage = currentChat.messages.find(msg => msg.role === 'user')
      if (firstUserMessage) {
        const title = firstUserMessage.content.slice(0, 50) + (firstUserMessage.content.length > 50 ? '...' : '')
        setChats(prev => prev.map(chat => 
          chat.id === currentChatId ? { ...chat, title } : chat
        ))
      }
    }
  }, [currentChat, currentChatId])

  return (
    <div className="app">
      <Sidebar
        show={showSidebar}
        onClose={() => setShowSidebar(false)}
        chats={chats}
        currentChatId={currentChatId}
        onSelectChat={handleSelectChat}
        onDeleteChat={handleDeleteChat}
        onNewChat={handleNewChat}
      />
      <div className="main-content">
        <header className="header">
          <button
            className="sidebar-toggle"
            onClick={() => setShowSidebar(!showSidebar)}
            aria-label="Toggle sidebar"
          >
            {showSidebar ? '✕' : '☰'}
          </button>
          <h1 className="header-title">AI Chat Assistant</h1>
        </header>
        <div className="chat-container">
          {messages.length === 0 ? (
            <div className="welcome-screen">
              <h2>Welcome to AI Chat Assistant</h2>
              <p>Start a conversation by typing a message below</p>
            </div>
          ) : (
            <div className="messages">
              {messages.map((message) => (
                <ChatMessage key={message.id} message={message} />
              ))}
              {isLoading && (
                <div className="loading-indicator">
                  <div className="typing-dots">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                  <div className="thinking-text">Thinking...</div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
          <ChatInput
            onSendMessage={handleSendMessage}
            isLoading={isLoading}
            selectedModel={currentModel}
            availableModels={availableModels}
            onModelChange={handleModelChange}
          />
        </div>
      </div>
    </div>
  )
}

export default App

