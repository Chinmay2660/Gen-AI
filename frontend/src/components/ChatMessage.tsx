import { useState, useRef, useEffect } from 'react'
import { Message } from '../types'
import { Citation } from '../types/rag'
import { parseCodeBlocks } from '../utils/codeParser'
import { useToast } from './Toast'
import './ChatMessage.css'

interface ChatMessageProps {
  message: Message
  citations?: Citation[]
  isStreaming?: boolean
  onEdit?: (messageId: string, newContent: string) => void
  onRegenerate?: (messageId: string) => void
  onCitationClick?: (citation: Citation) => void
}

// Minimal inline markdown: **bold** and `code` (no HTML injection, React escapes text).
const renderInline = (line: string) =>
  line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((seg, i) =>
    seg.startsWith('**') && seg.endsWith('**') && seg.length > 4 ? <strong key={i}>{seg.slice(2, -2)}</strong>
    : seg.startsWith('`') && seg.endsWith('`') && seg.length > 2 ? <code key={i} className="inline-code">{seg.slice(1, -1)}</code>
    : seg)

const ChatMessage = ({ message, citations, isStreaming, onEdit, onRegenerate, onCitationClick }: ChatMessageProps) => {
  const toast = useToast()
  const isUser = message.role === 'user'
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  const [editContent, setEditContent] = useState(message.content)
  const editInputRef = useRef<HTMLTextAreaElement>(null)

  const handleCopy = async (code: string, index: number) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedIndex(index)
      toast.success('Code copied to clipboard', { duration: 1800 })
      setTimeout(() => setCopiedIndex(null), 2000)
    } catch (err) {
      console.error('Failed to copy:', err)
      toast.error('Could not copy. Your browser blocked clipboard access.')
    }
  }

  const renderContent = () => {
    if (!message.content) {
      return (
        <div className="typing-wrap" role="status" aria-label={message.status || 'Assistant is typing'}>
          <div className="typing-dots"><span></span><span></span><span></span></div>
          {message.status && <span className="typing-status">{message.status}</span>}
        </div>
      )
    }

    // Only parse code blocks for assistant messages
    if (isUser) {
      return <div className="message-text-content">{message.content}</div>
    }
    const parsed = parseCodeBlocks(message.content)
    
    return (
      <div className={`message-text-content${isStreaming ? ' streaming' : ''}`}>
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
                    aria-label="Copy code"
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
                {part.content.trim().split('\n').map((line, lineIndex) => (
                  line ? <div key={lineIndex}>{renderInline(line)}</div> : <div key={lineIndex} className="blank-line" />
                ))}
              </div>
            )
          }
        })}
      </div>
    )
  }

  const handleSaveEdit = () => {
    if (editContent.trim() && onEdit) {
      onEdit(message.id, editContent.trim())
      setIsEditing(false)
    }
  }

  const handleCancelEdit = () => {
    setEditContent(message.content)
    setIsEditing(false)
  }

  const handleRegenerate = () => {
    if (onRegenerate) {
      onRegenerate(message.id)
    }
  }

  // Focus at the end of text when editing starts
  useEffect(() => {
    if (isEditing && editInputRef.current) {
      const textarea = editInputRef.current
      textarea.focus()
      // Set cursor to end of text
      const length = textarea.value.length
      textarea.setSelectionRange(length, length)
    }
  }, [isEditing])

  return (
    <div className={`message ${isUser ? 'user' : 'assistant'}${message.error ? ' error' : ''}`}>
      <div className="message-content">
        <div className="message-avatar">
          {isUser ? 'You' : 'AI'}
        </div>
        <div className="message-text">
          {isUser && isEditing ? (
            <div className="message-edit-container">
              <textarea
                ref={editInputRef}
                className="message-edit-input"
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleSaveEdit()
                  } else if (e.key === 'Escape') {
                    handleCancelEdit()
                  }
                }}
                rows={3}
              />
              <div className="message-edit-actions">
                <button
                  className="message-edit-save"
                  onClick={handleSaveEdit}
                  title="Save and regenerate"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                  Save & Regenerate
                </button>
                <button
                  className="message-edit-cancel"
                  onClick={handleCancelEdit}
                  title="Cancel"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                  </svg>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              {message.error ? (
                <div className="message-error" role="alert">
                  <strong>Couldn't get a response</strong>
                  <span>{message.content}</span>
                </div>
              ) : renderContent()}
              {isUser && onEdit && (
                <button
                  className="message-edit-button"
                  onClick={() => setIsEditing(true)}
                  title="Edit message"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                  </svg>
                </button>
              )}
              {!isUser && onRegenerate && (
                <button
                  className="message-regenerate-button"
                  onClick={handleRegenerate}
                  title="Regenerate response"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="23 4 23 10 17 10"></polyline>
                    <polyline points="1 20 1 14 7 14"></polyline>
                    <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
                  </svg>
                  Regenerate
                </button>
              )}
              {!isUser && citations && citations.length > 0 && (
                <div className="citations">
                  <div className="citations-header">Sources:</div>
                  {citations.map((citation, idx) => (
                    <button key={idx} type="button" className="citation-item" onClick={() => onCitationClick?.(citation)} title="View the source passage">
                      {citation.documentName && <span className="citation-doc">{citation.documentName}</span>}
                      <span className="citation-page">Page {citation.pageNumber}</span>
                      {citation.section && (
                        <span className="citation-section"> • {citation.section}</span>
                      )}
                      {citation.clause && (
                        <span className="citation-clause"> • Clause: {citation.clause}</span>
                      )}
                      <span className="citation-score">({(citation.relevanceScore * 100).toFixed(0)}% relevant)</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default ChatMessage

