import { useMemo, useState } from 'react'
import { Chat } from '../types'
import PDFUpload from './PDFUpload'
import RenameChatModal from './RenameChatModal'
import PasswordModal from './PasswordModal'
import ConfirmDialog from './ConfirmDialog'
import { getUser, logout } from '../services/api'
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
  onClearChats: () => void
  onOpenUsage: () => void
  selectedDocuments?: string[]
  onDocumentSelected?: (documentIds: string[]) => void
  onDocumentUploaded?: (document: any) => void
}

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
const groupOf = (d: Date) => {
  const days = Math.round((dayStart(new Date()) - dayStart(d)) / 86400000)
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days <= 7 ? 'Previous 7 days' : 'Older'
}
const ORDER = ['Today', 'Yesterday', 'Previous 7 days', 'Older']

const Sidebar = ({ show, onClose, chats, currentChatId, onSelectChat, onDeleteChat, onEditChat, onNewChat, onClearChats, onOpenUsage, selectedDocuments = [], onDocumentSelected, onDocumentUploaded }: SidebarProps) => {
  const [query, setQuery] = useState('')
  const [renaming, setRenaming] = useState<Chat | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [pwOpen, setPwOpen] = useState(false)

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = chats
      .filter((c) => !q || c.title.toLowerCase().includes(q) || c.messages.some((m) => m.content.toLowerCase().includes(q)))
      .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt))
    const map = new Map<string, Chat[]>()
    list.forEach((c) => { const g = groupOf(new Date(c.updatedAt)); map.set(g, [...(map.get(g) || []), c]) })
    return ORDER.filter((g) => map.has(g)).map((g) => ({ name: g, items: map.get(g)! }))
  }, [chats, query])

  const preview = (c: Chat) => {
    const last = c.messages[c.messages.length - 1]
    return last ? last.content.replace(/```[\s\S]*?```/g, '[code]').replace(/[*`#]/g, '').replace(/\s+/g, ' ').trim().slice(0, 48) : 'No messages yet'
  }

  return (
    <>
      {show && <div className="sidebar-overlay show" onClick={onClose} />}
      <aside className={`sidebar ${show ? 'show' : ''}`} aria-label="Sidebar">
        <div className="sb-top">
          <div className="sb-brand">
            <span className="sb-logo">✦</span>
            <span className="sb-name">AI Chat</span>
            <button className="close-sidebar" onClick={onClose} aria-label="Close sidebar">✕</button>
          </div>
          <button className="new-chat-button" onClick={() => { onNewChat(); onClose() }}>
            <span aria-hidden="true">＋</span> New chat
          </button>
        </div>

        <div className="sb-scroll">
          <section className="sb-section">
            <PDFUpload selectedDocuments={selectedDocuments} onDocumentSelected={onDocumentSelected} onDocumentUploaded={onDocumentUploaded} />
          </section>

          <section className="sb-section">
            <div className="sb-label">Chats</div>
            {chats.length > 0 && (
              <div className="sb-search">
                <span aria-hidden="true">⌕</span>
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search chats" aria-label="Search chats" />
                {query && <button onClick={() => setQuery('')} aria-label="Clear search">✕</button>}
              </div>
            )}

            {chats.length === 0 ? (
              <div className="sb-empty"><strong>No chats yet</strong><span>Start a new conversation above.</span></div>
            ) : groups.length === 0 ? (
              <div className="sb-empty"><strong>No matches</strong><span>Nothing found for “{query}”.</span></div>
            ) : (
              groups.map((g) => (
                <div key={g.name} className="chat-group">
                  <div className="chat-group-name">{g.name}</div>
                  {g.items.map((chat) => (
                    <div key={chat.id} className={`chat-item ${chat.id === currentChatId ? 'active' : ''}`}>
                      <button className="chat-item-button" onClick={() => { onSelectChat(chat.id); onClose() }} aria-current={chat.id === currentChatId ? 'page' : undefined}>
                        <span className="chat-item-title">{chat.title}</span>
                        <span className="chat-item-preview">{preview(chat)}</span>
                      </button>
                      <div className="chat-item-actions">
                        <button onClick={() => setRenaming(chat)} aria-label={`Rename ${chat.title}`} title="Rename">✎</button>
                        <button className="danger" onClick={() => onDeleteChat(chat.id)} aria-label={`Delete ${chat.title}`} title="Delete">🗑</button>
                      </div>
                    </div>
                  ))}
                </div>
              ))
            )}
          </section>
        </div>

        <div className="sb-footer">
          <div className="sb-account">
            <span className="sb-avatar" aria-hidden="true">{(getUser()?.name || getUser()?.email || '?')[0].toUpperCase()}</span>
            <span className="sb-who">
              <span className="sb-name">{getUser()?.name}</span>
              <span className="sb-email" title={getUser()?.email}>{getUser()?.email}</span>
            </span>
            {getUser()?.role === 'admin' && <span className="sb-role">Admin</span>}
          </div>
          <div className="sb-actions">
            <button onClick={onOpenUsage} title="Usage & cost"><span aria-hidden="true">📊</span>Usage</button>
            <button onClick={() => setPwOpen(true)} title="Change password"><span aria-hidden="true">🔑</span>Password</button>
            <button className="danger" onClick={() => setConfirmClear(true)} disabled={chats.length === 0} title="Clear all chats"><span aria-hidden="true">🗑</span>Clear</button>
            <button className="danger" onClick={logout} title="Sign out"><span aria-hidden="true">⎋</span>Sign out</button>
          </div>
        </div>
      </aside>

      {pwOpen && <PasswordModal onClose={() => setPwOpen(false)} />}
      {renaming && <RenameChatModal title={renaming.title} onSave={(t) => { onEditChat(renaming.id, t); setRenaming(null) }} onClose={() => setRenaming(null)} />}
      {confirmClear && (
        <ConfirmDialog title="Clear all chats?" message={`This removes all ${chats.length} conversation${chats.length > 1 ? 's' : ''} from this browser. This can't be undone.`} confirmLabel="Clear all" onConfirm={() => { setConfirmClear(false); onClearChats() }} onCancel={() => setConfirmClear(false)} />
      )}
    </>
  )
}

export default Sidebar
