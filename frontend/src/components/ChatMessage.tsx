import { useState } from 'react'
import { Message } from '../types'
import { parseCodeBlocks } from '../utils/codeParser'
import './ChatMessage.css'

interface ChatMessageProps {
  message: Message
}

const ChatMessage = ({ message }: ChatMessageProps) => {
  const isUser = message.role === 'user'
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null)

  const handleCopy = async (code: string, index: number) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedIndex(index)
      setTimeout(() => setCopiedIndex(null), 2000)
    } catch (err) {
      console.error('Failed to copy:', err)
    }
  }

  const renderContent = () => {
    if (!message.content) {
      return <div className="empty-message">Thinking...</div>
    }

    // Only parse code blocks for assistant messages
    if (isUser) {
      return <div className="message-text-content">{message.content}</div>
    }

    console.log('message.content', message.content)
    const parsed = parseCodeBlocks(message.content)
    console.log('parsed', parsed)
    
    return (
      <div className="message-text-content">
        {parsed.parts.map((part, index) => {
          if (part.type === 'code') {
            return (
              <div key={index} className="code-block-wrapper">
                <div className="code-block-header">
                  <span className="code-language">{part.language || 'code'}</span>
                  <button
                    className="copy-button"
                    onClick={() => handleCopy(part.content, index)}
                    title="Copy code"
                  >
                    {copiedIndex === index ? '✓ Copied' : '📋 Copy'}
                  </button>
                </div>
                <pre className="code-block">
                  <code>{part.content}</code>
                </pre>
              </div>
            )
          } else {
            return (
              <div key={index} className="message-text-part">
                {part.content.split('\n').map((line, lineIndex) => (
                  <div key={lineIndex}>{line || '\u00A0'}</div>
                ))}
              </div>
            )
          }
        })}
      </div>
    )
  }

  return (
    <div className={`message ${isUser ? 'user' : 'assistant'}`}>
      <div className="message-content">
        <div className="message-avatar">
          {isUser ? '👤' : '🤖'}
        </div>
        <div className="message-text">
          {renderContent()}
        </div>
      </div>
    </div>
  )
}

export default ChatMessage

