import { useState, useRef, useEffect } from 'react'
import ChatMessage from './components/ChatMessage'
import ChatInput from './components/ChatInput'
import Sidebar from './components/Sidebar'
import { Message, Model, Chat } from './types'
import { streamMessage, getModels, streamRAG, listDocuments, User } from './services/api'
import SourceModal from './components/SourceModal'
import UsageModal from './components/UsageModal'
import { Citation } from './types/rag'
import { selectMethod } from './utils/methodSelector'
import { getErrorMessage } from './utils/errors'
import { useToast } from './components/Toast'
import './App.css'

function App({ user }: { user: User }) {
  const storageKey = `chats:${user.id}`
  const toast = useToast()
  const [chats, setChats] = useState<Chat[]>([])
  const [currentChatId, setCurrentChatId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [showSidebar, setShowSidebar] = useState(false)
  const [availableModels, setAvailableModels] = useState<Model[]>([])
  const [defaultModel, setDefaultModel] = useState<Model>('gpt-4.1')
  const [selectedDocuments, setSelectedDocuments] = useState<string[]>([])
  const [allDocuments, setAllDocuments] = useState<any[]>([]) // Store all documents for display
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const hydrated = useRef(false) // don't overwrite saved chats before they've been read
  const processingRef = useRef(false) // blocks a second send while one is starting
  const abortRef = useRef<AbortController | null>(null)
  const [source, setSource] = useState<Citation | null>(null)
  const [showUsage, setShowUsage] = useState(false)

  const currentChat = chats.find(chat => chat.id === currentChatId)
  // Deduplicate messages by ID to prevent rendering duplicates
  const messages = (currentChat?.messages || []).filter((msg, index, self) => 
    index === self.findIndex(m => m.id === msg.id)
  )
  // Saved chats may reference a model that no longer exists; fall back to the default.
  const resolveModel = (m?: Model): Model =>
    m && (availableModels.length === 0 || availableModels.includes(m)) ? m : defaultModel
  const currentModel = resolveModel(currentChat?.model)

  // Fetch models and documents from backend on mount
  useEffect(() => {
    const fetchData = async () => {
      try {
        const data = await getModels()
        setAvailableModels(data.models)
        setDefaultModel(data.defaultModel)
      } catch (error) {
        console.error('Failed to fetch models:', error)
        setAvailableModels(['gpt-4.1', 'gpt-4o'])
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
    hydrated.current = true
    
    // Chats saved before accounts existed (one shared key) belong to the first/admin account.
    const legacy = user.role === 'admin' && !localStorage.getItem(storageKey) ? localStorage.getItem('chats') : null
    if (legacy) { localStorage.setItem(storageKey, legacy); localStorage.removeItem('chats') }
    const savedChats = localStorage.getItem(storageKey)
    if (savedChats) {
      try {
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
        toast.error('Your saved chats could not be read and were reset.')
        localStorage.removeItem(storageKey)
      }
    } else {
      // Create initial chat if none exist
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
    if (!hydrated.current) return
    if (chats.length > 0) {
      localStorage.setItem(storageKey, JSON.stringify(chats))
    } else {
      // Clear localStorage if no chats remain
      localStorage.removeItem(storageKey)
    }
  }, [chats])

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const patchMessage = (chatId: string, msgId: string, fn: (m: Message) => Message) =>
    setChats(prev => prev.map(c => c.id === chatId ? { ...c, messages: c.messages.map(m => (m.id === msgId ? fn(m) : m)), updatedAt: new Date() } : c))

  const newId = (kind: string) => `${Date.now()}-${kind}-${Math.random().toString(36).slice(2, 11)}`

  const handleStop = () => abortRef.current?.abort()

  /**
   * Sends `content` as a new user turn. `keep` = how many existing messages of the chat to keep before it
   * (used by edit/regenerate to drop the old tail); omitted = append to the end. All state is computed here from the
   * current render's chats, so there are no timers or side effects inside state updaters.
   */
  const sendMessage = async (content: string, keep?: number) => {
    if (!content.trim() || isLoading || processingRef.current) return
    processingRef.current = true

    let chatId = currentChatId
    let base: Message[] = chats.find(c => c.id === chatId)?.messages || []
    if (!chatId || !chats.some(c => c.id === chatId)) {
      const chat: Chat = { id: Date.now().toString(), title: 'New Chat', messages: [], model: defaultModel, createdAt: new Date(), updatedAt: new Date() }
      setChats(prev => [chat, ...prev]); setCurrentChatId(chat.id)
      chatId = chat.id; base = []
    }
    const id = chatId
    if (keep !== undefined) base = base.slice(0, keep)

    const chatModel = resolveModel(chats.find(c => c.id === id)?.model)
    const userMsg: Message = { id: newId('user'), role: 'user', content, timestamp: new Date() }
    const botMsg: Message = { id: newId('assistant'), role: 'assistant', content: '', timestamp: new Date() }
    setChats(prev => prev.map(c => c.id === id ? { ...c, messages: [...base, userMsg, botMsg], updatedAt: new Date() } : c))

    const controller = new AbortController()
    abortRef.current = controller
    setIsLoading(true)
    try {
      if (selectedDocuments.length > 0) {
        const result = await streamRAG(
          { query: content, sessionId: id, documentIds: selectedDocuments },
          (chunk) => patchMessage(id, botMsg.id, m => ({ ...m, status: undefined, content: m.content + chunk })),
          { signal: controller.signal, onStatus: (status) => patchMessage(id, botMsg.id, m => (m.content ? m : { ...m, status })) },
        )
        patchMessage(id, botMsg.id, m => ({ ...m, status: undefined, content: result.answer, citations: result.citations }))
      } else {
        const method = selectMethod(content)
        await streamMessage(
          content, chatModel, method,
          (chunk, replace) => patchMessage(id, botMsg.id, m => ({ ...m, content: replace ? chunk : m.content + chunk })),
          () => {},
          { chatId: id, signal: controller.signal },
        )
      }
    } catch (error: any) {
      if (error?.name === 'AbortError') {
        // Stopped by the user: keep whatever has streamed so far; drop the bubble if nothing arrived.
        setChats(prev => prev.map(c => c.id === id ? { ...c, messages: c.messages.filter(m => m.id !== botMsg.id || m.content) } : c))
      } else {
        console.error('Send failed:', error)
        const message = getErrorMessage(error, 'Failed to get a response.')
        toast.error(message)
        patchMessage(id, botMsg.id, m => ({ ...m, status: undefined, content: message, error: true }))
      }
    } finally {
      abortRef.current = null
      processingRef.current = false
      setIsLoading(false)
    }
  }
  const handleSendMessage = (content: string) => sendMessage(content)

  const handleNewChat = () => {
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
    const deleted = chats.find(c => c.id === chatId)
    const deletedIndex = chats.findIndex(c => c.id === chatId)
    if (deleted) {
      toast.info(`Deleted "${deleted.title}"`, {
        action: {
          label: 'Undo',
          onClick: () => {
            setChats(prev => [...prev.slice(0, deletedIndex), deleted, ...prev.slice(deletedIndex)])
            setCurrentChatId(deleted.id)
          },
        },
        duration: 6000,
      })
    }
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

  const handleClearChats = () => {
    setChats([])
    setCurrentChatId(null)
    toast.info('All chats cleared')
  }

  const handleEditChat = (chatId: string, newTitle: string) => {
    setChats(prev => prev.map(chat => 
      chat.id === chatId ? { ...chat, title: newTitle, updatedAt: new Date() } : chat
    ))
  }

  const handleSelectChat = (chatId: string) => {
    setCurrentChatId(chatId)
    setShowSidebar(false)
  }

  // Edit: replace that user message and everything after it. Regenerate: re-ask the user message before an answer.
  const handleEditMessage = (messageId: string, newContent: string) => {
    const i = messages.findIndex(m => m.id === messageId)
    if (i !== -1) sendMessage(newContent, i)
  }

  const handleRegenerateMessage = (messageId: string) => {
    const i = messages.findIndex(m => m.id === messageId)
    for (let u = i - 1; u >= 0; u--) {
      if (messages[u].role === 'user') return void sendMessage(messages[u].content, u)
    }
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
        onClearChats={handleClearChats}
        onOpenUsage={() => setShowUsage(true)}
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
          <h1 className="header-title">{chats.find(c => c.id === currentChatId)?.title || 'New chat'}</h1>
          <span className="header-model">{currentModel}</span>
        </header>
        <div className="chat-container">
          {messages.length === 0 ? (
            <div className="welcome-screen">
              <div className="welcome-logo">✦</div>
              <h2>How can I help you today?</h2>
              <p>Ask anything, or upload a PDF in the sidebar to chat with your documents.</p>
              <div className="suggestions">
                {['Explain how RAG works in simple terms', 'Write a TypeScript debounce function', 'Summarize the key points of my PDF', 'Give me ideas for a weekend project'].map((t) => (
                  <button key={t} className="suggestion" onClick={() => handleSendMessage(t)}>{t}</button>
                ))}
              </div>
            </div>
          ) : (
            <div className="messages" role="log" aria-live="polite" aria-label="Conversation">
              {messages.map((message) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                  citations={message.citations}
                  isStreaming={isLoading && message.id === messages[messages.length - 1]?.id}
                  onEdit={handleEditMessage}
                  onRegenerate={handleRegenerateMessage}
                  onCitationClick={setSource}
                />
              ))}
              <div ref={messagesEndRef} />
            </div>
          )}
          <ChatInput
            onSendMessage={handleSendMessage}
            onStop={handleStop}
            isLoading={isLoading}
            selectedModel={currentModel}
            availableModels={availableModels}
            onModelChange={handleModelChange}
            selectedDocuments={selectedDocuments}
            documents={allDocuments}
          />
        </div>
      </div>
      {source && <SourceModal citation={source} onClose={() => setSource(null)} />}
      {showUsage && <UsageModal chatTitles={Object.fromEntries(chats.map(c => [c.id, c.title]))} onClose={() => setShowUsage(false)} />}
    </div>
  )
}

export default App

