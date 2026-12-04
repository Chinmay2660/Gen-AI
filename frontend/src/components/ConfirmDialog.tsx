import { useEffect, useRef } from 'react'
import './ConfirmDialog.css'

interface Props { title: string; message: string; confirmLabel?: string; onConfirm: () => void; onCancel: () => void }

const ConfirmDialog = ({ title, message, confirmLabel = 'Delete', onConfirm, onCancel }: Props) => {
  const cancelRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    cancelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onCancel])

  return (
    <div className="confirm-backdrop" onClick={onCancel}>
      <div className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-msg" onClick={(e) => e.stopPropagation()}>
        <h3 id="confirm-title">{title}</h3>
        <p id="confirm-msg">{message}</p>
        <div className="confirm-actions">
          <button ref={cancelRef} className="confirm-cancel" onClick={onCancel}>Cancel</button>
          <button className="confirm-ok" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  )
}
export default ConfirmDialog
