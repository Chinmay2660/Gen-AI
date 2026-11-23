import { useState, useRef, useEffect } from 'react'
import ChatMessage from './components/ChatMessage'
import ChatInput from './components/ChatInput'
import Sidebar from './components/Sidebar'
import { Message, Model, Chat } from './types'
import { streamMessage, getModels, queryRAG } from './services/api'
import { selectMethod } from './utils/methodSelector'
import { Citation } from './types/rag'
import './App.css'

function App() {
  const [chats, setChats] = useState<Chat[]>([])
  const [currentChatId, setCurrentChatId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [showSidebar, setShowSidebar] = useState(false)
  const [availableModels, setAvailableModels] = useState<Model[]>([])
  const [selectedDocuments, setSelectedDocuments] = useState<string[]>([])
  const [allDocuments, setAllDocuments] = useState<any[]>([]) // Store all documents for display
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const processingRef = useRef<string | null>(null) // Track currently processing message ID

  const currentChat = chats.find(chat => chat.id === currentChatId)
  // Deduplicate messages by ID to prevent rendering duplicates
  const messages = (currentChat?.messages || []).filter((msg, index, self) => 
    index === self.findIndex(m => m.id === msg.id)
  )
  const currentModel = currentChat?.model || 'gpt-4o'

  // Fetch models and documents from backend on mount
  useEffect(() => {
    const fetchData = async () => {
      try {
        const data = await getModels()
        setAvailableModels(data.models)
      } catch (error) {
        console.error('Failed to fetch models:', error)
        setAvailableModels(['gpt-4o', 'gpt-4-turbo', 'gpt-3.5-turbo', 'gpt-4', 'gpt-4o-mini'])
      }
      
      // Load documents
      try {
        const docs = await listDocuments()
        setAllDocuments(docs)
      } catch (error) {
        console.error('Failed to fetch documents:', error)
      }
    }
    fetchData()
  }, [])

  // Load chats from localStorage on mount (only once)
  useEffect(() => {
    if (availableModels.length === 0) return // Wait for models to load
    if (chats.length > 0) return // Don't reload if chats already exist
    
    const savedChats = localStorage.getItem('chats')
    if (savedChats) {
      try {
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
      } catch (error) {
        console.error('Error parsing saved chats:', error)
        localStorage.removeItem('chats')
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
  }, [availableModels])

  // Save chats to localStorage whenever chats change
  useEffect(() => {
    if (chats.length > 0) {
      localStorage.setItem('chats', JSON.stringify(chats))
    } else {
      // Clear localStorage if no chats remain
      localStorage.removeItem('chats')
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

    // If documents are selected, use RAG instead of direct AI
    if (selectedDocuments.length > 0) {
      try {
        const response = await queryRAG({
          query: content,
          sessionId: chatId || undefined,
          documentIds: selectedDocuments,
        })

        // Add assistant message with citations
        const assistantMessageId = `${Date.now()}-assistant-${Math.random().toString(36).substr(2, 9)}`
        const assistantMessage: Message & { citations?: Citation[] } = {
          id: assistantMessageId,
          role: 'assistant',
          content: response.answer,
          timestamp: new Date(),
          citations: response.citations,
        }

        setChats(prev => prev.map(chat => {
          if (chat.id === chatId) {
            const updated = [...chat.messages]
            // Remove placeholder if exists
            const lastMsg = updated[updated.length - 1]
            if (lastMsg && lastMsg.role === 'assistant' && lastMsg.content === '') {
              updated.pop()
            }
            return { ...chat, messages: [...updated, assistantMessage], updatedAt: new Date() }
          }
          return chat
        }))

        setIsLoading(false)
        processingRef.current = null
        return
      } catch (error: any) {
        console.error('RAG query error:', error)
        setIsLoading(false)
        processingRef.current = null
        
        // Add error message
        const errorMessage: Message = {
          id: `${Date.now()}-error`,
          role: 'assistant',
          content: `Error: ${error.message || 'Failed to get response from RAG system'}`,
          timestamp: new Date(),
        }
        
        setChats(prev => prev.map(chat => {
          if (chat.id === chatId) {
            const updated = [...chat.messages]
            const lastMsg = updated[updated.length - 1]
            if (lastMsg && lastMsg.role === 'assistant' && lastMsg.content === '') {
              updated.pop()
            }
            return { ...chat, messages: [...updated, errorMessage], updatedAt: new Date() }
          }
          return chat
        }))
        return
      }
    }

    // AI automatically selects the best method based on prompt
    const selectedMethod = selectMethod(content)
    console.log('🤖 Selected method:', selectedMethod, 'for prompt:', content.substring(0, 50) + '...')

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
                      // Detect if chunk is a JSON object (for streamObject) or plain text
                      // JSON objects typically start with { and are parseable
                      let isObjectChunk = false
                      if (selectedMethod === 'streamObject') {
                        try {
                          const parsed = JSON.parse(chunk)
                          // If it's a valid JSON object (not a string or array), treat as object chunk
                          if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
                            isObjectChunk = true
                          }
                        } catch {
                          // Not valid JSON, treat as text
                          isObjectChunk = false
                        }
                      }
                      
                      if (isObjectChunk) {
                        // Replace content with latest partial object
                        updated[assistantMsgIndex] = {
                          ...assistantMsg,
                          content: chunk
                        }
                      } else {
                        // For streamText or when streamObject falls back to text, append chunks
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
        // If this was the current chat, switch to another or clear selection
        setCurrentChatId(filtered.length > 0 ? filtered[0].id : null)
      }
      // If no chats remain, return empty array (don't auto-create a new one)
      return filtered
    })
  }

  const handleEditChat = (chatId: string, newTitle: string) => {
    console.log('[Edit Chat] Editing chat:', chatId, 'New title:', newTitle)
    setChats(prev => prev.map(chat => 
      chat.id === chatId ? { ...chat, title: newTitle, updatedAt: new Date() } : chat
    ))
  }

  const handleSelectChat = (chatId: string) => {
    setCurrentChatId(chatId)
    setShowSidebar(false)
  }

  const handleEditMessage = (messageId: string, newContent: string) => {
    if (!currentChatId) return
    
    setChats(prev => prev.map(chat => {
      if (chat.id === currentChatId) {
        const messageIndex = chat.messages.findIndex(msg => msg.id === messageId)
        if (messageIndex !== -1) {
          const updated = [...chat.messages]
          // Update the message content
          updated[messageIndex] = { ...updated[messageIndex], content: newContent }
          // Remove all assistant messages after this user message
          const nextUserIndex = updated.findIndex((msg, idx) => idx > messageIndex && msg.role === 'user')
          if (nextUserIndex !== -1) {
            updated.splice(messageIndex + 1, nextUserIndex - messageIndex - 1)
          } else {
            updated.splice(messageIndex + 1)
          }
          // Regenerate response
          setTimeout(() => {
            handleSendMessage(newContent)
          }, 100)
          return { ...chat, messages: updated, updatedAt: new Date() }
        }
      }
      return chat
    }))
  }

  const handleRegenerateMessage = (messageId: string) => {
    if (!currentChatId) return
    
    setChats(prev => prev.map(chat => {
      if (chat.id === currentChatId) {
        const messageIndex = chat.messages.findIndex(msg => msg.id === messageId)
        if (messageIndex !== -1 && chat.messages[messageIndex].role === 'assistant') {
          const updated = [...chat.messages]
          // Find the previous user message
          let userMessageIndex = messageIndex - 1
          while (userMessageIndex >= 0 && updated[userMessageIndex].role !== 'user') {
            userMessageIndex--
          }
          if (userMessageIndex >= 0) {
            // Remove the assistant message and all messages after it
            updated.splice(messageIndex)
            // Regenerate response
            setTimeout(() => {
              handleSendMessage(updated[userMessageIndex].content)
            }, 100)
            return { ...chat, messages: updated, updatedAt: new Date() }
          }
        }
      }
      return chat
    }))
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
        onEditChat={handleEditChat}
        onNewChat={handleNewChat}
        selectedDocuments={selectedDocuments}
        onDocumentSelected={setSelectedDocuments}
        onDocumentUploaded={(doc) => {
          setAllDocuments(prev => {
            // Check if document already exists
            if (prev.find(d => d.id === doc.id)) {
              return prev
            }
            return [...prev, doc]
          })
        }}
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
                <ChatMessage
                  key={message.id}
                  message={message}
                  citations={(message as any).citations}
                  onEdit={handleEditMessage}
                  onRegenerate={handleRegenerateMessage}
                />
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
            selectedDocuments={selectedDocuments}
            documents={allDocuments}
          />
        </div>
      </div>
    </div>
  )
}

export default App

