import { useState } from 'react'
import { Chat } from '../types'
import PDFUpload from './PDFUpload'
import './Sidebar.css'

interface SidebarProps {
  show: boolean
  onClose: () => void
  chats: Chat[]
  currentChatId: string | null
  onSelectChat: (chatId: string) => void
  onDeleteChat: (chatId: string) => void
  onEditChat: (chatId: string, newTitle: string) => void
  onNewChat: () => void
  selectedDocuments?: string[]
  onDocumentSelected?: (documentIds: string[]) => void
  onDocumentUploaded?: (document: any) => void
}

const Sidebar = ({
  show,
  onClose,
  chats,
  currentChatId,
  onSelectChat,
  onDeleteChat,
  onEditChat,
  onNewChat,
  selectedDocuments = [],
  onDocumentSelected,
  onDocumentUploaded,
}: SidebarProps) => {
  const [editingChatId, setEditingChatId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')

  const handleEditClick = (e: React.MouseEvent, chat: Chat) => {
    e.stopPropagation()
    e.preventDefault()
    setEditingChatId(chat.id)
    setEditTitle(chat.title)
  }

  const handleEditSave = (e: React.MouseEvent, chatId: string) => {
    e.stopPropagation()
    e.preventDefault()
    if (editTitle.trim()) {
      onEditChat(chatId, editTitle.trim())
    }
    setEditingChatId(null)
    setEditTitle('')
  }

  const handleEditCancel = (e: React.MouseEvent) => {
    e.stopPropagation()
    e.preventDefault()
    setEditingChatId(null)
    setEditTitle('')
  }

  return (
    <>
      {show && <div className={`sidebar-overlay ${show ? 'show' : ''}`} onClick={onClose} />}
      <div className={`sidebar ${show ? 'show' : ''}`}>
        <div className="sidebar-header">
          <button className="new-chat-button" onClick={onNewChat}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="12" y1="5" x2="12" y2="19"></line>
              <line x1="5" y1="12" x2="19" y2="12"></line>
            </svg>
            <span>New Chat</span>
          </button>
          <button className="close-sidebar" onClick={onClose} aria-label="Close sidebar">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
        <div className="sidebar-content">
          <div className="sidebar-section pdf-section">
            <PDFUpload 
              selectedDocuments={selectedDocuments}
              onDocumentSelected={onDocumentSelected}
              onDocumentUploaded={onDocumentUploaded}
            />
          </div>
          <div className="sidebar-section chats-section">
            <div className="section-header">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
              </svg>
              <h3>Recent Chats</h3>
            </div>
            <div className="chats-list">
              {chats.length === 0 ? (
                <div className="empty-chats">
                  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.3">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                  </svg>
                  <p>No chats yet</p>
                  <span>Start a new conversation</span>
                </div>
              ) : (
                chats.map((chat) => (
                  <div
                    key={chat.id}
                    className={`chat-item ${chat.id === currentChatId ? 'active' : ''}`}
                  >
                    {editingChatId === chat.id ? (
                      <div className="chat-item-edit-input">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              handleEditSave(e as any, chat.id)
                            } else if (e.key === 'Escape') {
                              handleEditCancel(e as any)
                            }
                          }}
                          onClick={(e) => e.stopPropagation()}
                          autoFocus
                          className="edit-title-input"
                        />
                        <button
                          className="chat-item-save"
                          onClick={(e) => handleEditSave(e, chat.id)}
                          title="Save"
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <polyline points="20 6 9 17 4 12"></polyline>
                          </svg>
                        </button>
                        <button
                          className="chat-item-cancel"
                          onClick={(e) => handleEditCancel(e)}
                          title="Cancel"
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <line x1="18" y1="6" x2="6" y2="18"></line>
                            <line x1="6" y1="6" x2="18" y2="18"></line>
                          </svg>
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          className="chat-item-button"
                          onClick={() => {
                            onSelectChat(chat.id)
                            onClose()
                          }}
                        >
                          <div className="chat-item-icon">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                            </svg>
                          </div>
                          <div className="chat-item-content">
                            <span className="chat-item-title">{chat.title}</span>
                            <span className="chat-item-preview">
                              {chat.messages.length > 0
                                ? chat.messages[chat.messages.length - 1].content.slice(0, 40) + '...'
                                : 'Empty chat'}
                            </span>
                          </div>
                        </button>
                        <div className="chat-item-actions">
                          <button
                            className="chat-item-edit"
                            onClick={(e) => handleEditClick(e, chat)}
                            title="Edit chat title"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                            </svg>
                          </button>
                          <button
                            className="chat-item-delete"
                            onClick={(e) => {
                              e.stopPropagation()
                              e.preventDefault()
                              onDeleteChat(chat.id)
                            }}
                            title="Delete chat"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <polyline points="3 6 5 6 21 6"></polyline>
                              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                            </svg>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

export default Sidebar

