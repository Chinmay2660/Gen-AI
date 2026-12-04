import { useState, FormEvent } from 'react'
import Modal from './Modal'

const RenameChatModal = ({ title, onSave, onClose }: { title: string; onSave: (t: string) => void; onClose: () => void }) => {
  const [value, setValue] = useState(title)
  const submit = (e: FormEvent) => { e.preventDefault(); if (value.trim()) onSave(value.trim()) }
  return (
    <Modal
      title="Rename chat" size="sm" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={submit} disabled={!value.trim() || value.trim() === title}>Save</button></>}
    >
      <form onSubmit={submit}>
        <input className="field" value={value} onChange={(e) => setValue(e.target.value)} maxLength={80} autoFocus onFocus={(e) => e.target.select()} aria-label="Chat title" />
      </form>
    </Modal>
  )
}
export default RenameChatModal
