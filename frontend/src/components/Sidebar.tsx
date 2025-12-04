import { Chat } from '../types'
import './Sidebar.css'

interface SidebarProps {
  show: boolean
  onClose: () => void
  chats: Chat[]
  currentChatId: string | null
  onSelectChat: (chatId: string) => void
  onDeleteChat: (chatId: string) => void
  onNewChat: () => void
}

const Sidebar = ({
  show,
  onClose,
  chats,
  currentChatId,
  onSelectChat,
  onDeleteChat,
  onNewChat,
}: SidebarProps) => {

  return (
    <>
      {show && <div className="sidebar-overlay" onClick={onClose} />}
      <div className={`sidebar ${show ? 'show' : ''}`}>
        <div className="sidebar-header">
          <button className="new-chat-button" onClick={onNewChat}>
            + New Chat
          </button>
          <button className="close-sidebar" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="sidebar-content">
          <div className="sidebar-section">
            <h3>Chats</h3>
            <div className="chats-list">
              {chats.length === 0 ? (
                <div className="empty-chats">No chats yet. Create a new one!</div>
              ) : (
                chats.map((chat) => (
                  <div
                    key={chat.id}
                    className={`chat-item ${chat.id === currentChatId ? 'active' : ''}`}
                  >
                    <button
                      className="chat-item-button"
                      onClick={() => {
                        onSelectChat(chat.id)
                        onClose()
                      }}
                    >
                      <span className="chat-item-title">{chat.title}</span>
                      <span className="chat-item-preview">
                        {chat.messages.length > 0
                          ? chat.messages[chat.messages.length - 1].content.slice(0, 30) + '...'
                          : 'Empty chat'}
                      </span>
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
                      🗑️
                    </button>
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

