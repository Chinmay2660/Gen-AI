import { useState, useRef, useEffect, KeyboardEvent } from 'react'
import ModelSelector from './ModelSelector'
import { Model } from '../types'
import './ChatInput.css'

interface ChatInputProps {
  onSendMessage: (message: string) => void
  isLoading: boolean
  selectedModel: Model
  availableModels: Model[]
  onModelChange: (model: Model) => void
}

const ChatInput = ({ onSendMessage, isLoading, selectedModel, availableModels, onModelChange }: ChatInputProps) => {
  const [input, setInput] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const prevLoadingRef = useRef(isLoading)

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

  return (
    <div className="chat-input-container">
      <div className="chat-input-wrapper">
        <ModelSelector
          selectedModel={selectedModel}
          availableModels={availableModels}
          onModelChange={onModelChange}
        />
        <textarea
          ref={textareaRef}
          className="chat-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyPress}
          placeholder="Message AI Assistant..."
          rows={1}
          disabled={isLoading}
        />
        <button
          className="send-button"
          onClick={handleSend}
          disabled={isLoading || !input.trim()}
          aria-label="Send message"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M22 2L11 13"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M22 2L15 22L11 13L2 9L22 2Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </div>
  )
}

export default ChatInput

