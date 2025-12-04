import { useState, useRef, useEffect } from 'react'
import { Chat } from '../types'
import './ChatDropdown.css'

interface ChatDropdownProps {
  chats: Chat[]
  currentChatId: string | null
  onSelectChat: (chatId: string) => void
  onNewChat: () => void
}

const ChatDropdown = ({ chats, currentChatId, onSelectChat, onNewChat }: ChatDropdownProps) => {
  const [isOpen, setIsOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const currentChat = chats.find(chat => chat.id === currentChatId)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  return (
    <div className="chat-dropdown" ref={dropdownRef}>
      <button
        className="chat-dropdown-button"
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className="chat-dropdown-title">
          {currentChat ? currentChat.title : 'Select Chat'}
        </span>
        <span className="chat-dropdown-arrow">{isOpen ? '▲' : '▼'}</span>
      </button>
      {isOpen && (
        <div className="chat-dropdown-menu">
          <button
            className="chat-dropdown-item new-chat-item"
            onClick={() => {
              onNewChat()
              setIsOpen(false)
            }}
          >
            + New Chat
          </button>
          {chats.length === 0 ? (
            <div className="chat-dropdown-empty">No chats yet</div>
          ) : (
            chats.map((chat) => (
              <button
                key={chat.id}
                className={`chat-dropdown-item ${chat.id === currentChatId ? 'active' : ''}`}
                onClick={() => {
                  onSelectChat(chat.id)
                  setIsOpen(false)
                }}
              >
                <span className="chat-item-title">{chat.title}</span>
                <span className="chat-item-date">
                  {new Date(chat.updatedAt).toLocaleDateString()}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}

export default ChatDropdown

