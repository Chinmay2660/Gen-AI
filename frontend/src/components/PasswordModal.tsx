import { FormEvent, useState } from 'react'
import Modal from './Modal'
import { changePassword } from '../services/api'
import { useToast } from './Toast'

const PasswordModal = ({ onClose }: { onClose: () => void }) => {
  const toast = useToast()
  const [f, setF] = useState({ current: '', next: '', confirm: '' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (f.next !== f.confirm) return setError('New passwords do not match.')
    setBusy(true); setError(null)
    try { await changePassword(f.current, f.next); toast.success('Password changed'); onClose() }
    catch (err: any) { setError(err.message) }
    finally { setBusy(false) }
  }

  return (
    <Modal title="Change password" onClose={onClose} size="sm">
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <input className="field" type="password" placeholder="Current password" value={f.current} onChange={set('current')} autoComplete="current-password" autoFocus required />
        <input className="field" type="password" placeholder="New password (8+ characters)" value={f.next} onChange={set('next')} autoComplete="new-password" required />
        <input className="field" type="password" placeholder="Confirm new password" value={f.confirm} onChange={set('confirm')} autoComplete="new-password" required />
        {error && <div className="gate-error" role="alert">{error}</div>}
        <button className="btn btn-primary" disabled={busy || !f.current || !f.next || !f.confirm}>{busy ? 'Saving…' : 'Change password'}</button>
      </form>
    </Modal>
  )
}
export default PasswordModal
