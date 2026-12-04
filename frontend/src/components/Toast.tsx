import { createContext, useCallback, useContext, useMemo, useRef, useState, ReactNode } from 'react'
import './Toast.css'

type Kind = 'success' | 'error' | 'info'
interface Toast { id: number; kind: Kind; message: string; action?: { label: string; onClick: () => void } }
interface Options { action?: Toast['action']; duration?: number }
interface ToastApi {
  success: (m: string, o?: Options) => void
  error: (m: string, o?: Options) => void
  info: (m: string, o?: Options) => void
}

const ToastContext = createContext<ToastApi | null>(null)

export const useToast = (): ToastApi => {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}

const ICONS: Record<Kind, string> = { success: '✓', error: '!', info: 'i' }

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(0)

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), [])

  const push = useCallback((kind: Kind, message: string, o: Options = {}) => {
    const id = ++nextId.current
    // Same message already showing: don't stack duplicates.
    setToasts((t) => (t.some((x) => x.message === message && x.kind === kind) ? t : [...t.slice(-3), { id, kind, message, action: o.action }]))
    setTimeout(() => dismiss(id), o.duration ?? (kind === 'error' ? 8000 : 4000))
  }, [dismiss])

  const api = useMemo<ToastApi>(() => ({
    success: (m, o) => push('success', m, o),
    error: (m, o) => push('error', m, o),
    info: (m, o) => push('info', m, o),
  }), [push])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-region" role="region" aria-label="Notifications">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`} role={t.kind === 'error' ? 'alert' : 'status'}>
            <span className="toast-icon" aria-hidden="true">{ICONS[t.kind]}</span>
            <span className="toast-message">{t.message}</span>
            {t.action && (
              <button className="toast-action" onClick={() => { t.action!.onClick(); dismiss(t.id) }}>{t.action.label}</button>
            )}
            <button className="toast-close" onClick={() => dismiss(t.id)} aria-label="Dismiss notification">✕</button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
