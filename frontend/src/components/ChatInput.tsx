import { useState, useRef, useEffect, KeyboardEvent } from 'react'
import ModelSelector from './ModelSelector'
import { Model } from '../types'
import { Document } from '../types/rag'
import './ChatInput.css'

interface ChatInputProps {
  onSendMessage: (message: string) => void
  onStop: () => void
  isLoading: boolean
  selectedModel: Model
  availableModels: Model[]
  onModelChange: (model: Model) => void
  selectedDocuments?: string[]
  documents?: Document[]
}

const ChatInput = ({ onSendMessage, onStop, isLoading, selectedModel, availableModels, onModelChange, selectedDocuments = [], documents = [] }: ChatInputProps) => {
  const [input, setInput] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const prevLoadingRef = useRef(isLoading)

  // Auto-grow textarea up to its max-height
  useEffect(() => {
    const el = textareaRef.current
    if (el) {
      el.style.height = 'auto'
      el.style.height = `${el.scrollHeight}px`
    }
  }, [input])

  // Auto-focus when loading completes
  useEffect(() => {
    if (prevLoadingRef.current && !isLoading) {
      // Loading just finished, focus the input
      setTimeout(() => {
        textareaRef.current?.focus()
      }, 100)
    }
    prevLoadingRef.current = isLoading
  }, [isLoading])

  const handleSend = () => {
    if (input.trim() && !isLoading) {
      onSendMessage(input.trim())
      setInput('')
    }
  }

  const handleKeyPress = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  // Get selected document names
  const selectedDocNames = selectedDocuments
    .map(id => documents.find(doc => doc.id === id)?.name)
    .filter(Boolean) as string[]

  return (
    <div className="chat-input-container">
      {selectedDocuments.length > 0 && (
        <div className="selected-documents-indicator">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
            <polyline points="14 2 14 8 20 8"></polyline>
          </svg>
          <span className="indicator-text">
            Using {selectedDocuments.length} document{selectedDocuments.length > 1 ? 's' : ''}: {selectedDocNames.join(', ')}
          </span>
        </div>
      )}
      <div className="chat-input-wrapper">
        <textarea
          ref={textareaRef}
          className="chat-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyPress}
          placeholder={selectedDocuments.length > 0 ? "Ask questions about your PDF documents..." : "Message AI Assistant..."}
          rows={1}
          disabled={isLoading}
        />
        <div className="composer-bar">
          <ModelSelector
            selectedModel={selectedModel}
            availableModels={availableModels}
            onModelChange={onModelChange}
          />
          <span className="composer-hint">Enter to send · Shift+Enter for new line</span>
          {isLoading ? (
            <button className="send-button stop" onClick={onStop} aria-label="Stop generating" title="Stop generating">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
            </button>
          ) : (
            <button className="send-button" onClick={handleSend} disabled={!input.trim()} aria-label="Send message">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path d="M22 2L11 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M22 2L15 22L11 13L2 9L22 2Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default ChatInput

