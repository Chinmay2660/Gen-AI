import { FormEvent, ReactNode, useEffect, useState } from 'react'
import { fetchMe, getAuthStatus, login, signup, User } from '../services/api'
import { getErrorMessage } from '../utils/errors'
import './LoginGate.css'

type State = 'loading' | 'open' | 'login' | 'unreachable'

const LoginGate = ({ children }: { children: (user: User) => ReactNode }) => {
  const [state, setState] = useState<State>('loading')
  const [user, setUser] = useState<User | null>(null)
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [allowSignup, setAllowSignup] = useState(true)
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const boot = async () => {
    setState('loading')
    try {
      const status = await getAuthStatus()
      setAllowSignup(status.allowSignup)
      const me = await fetchMe()
      if (me) { setUser(me); return setState('open') }
      setMode(status.hasUsers ? 'login' : 'signup')  // the very first visitor creates the admin account
      setState('login')
    } catch (e) {
      setError(getErrorMessage(e)); setState('unreachable')
    }
  }

  useEffect(() => {
    boot()
    const onRequired = () => { setUser(null); setError('Your session expired. Please sign in again.'); setState('login') }
    window.addEventListener('auth:required', onRequired)
    return () => window.removeEventListener('auth:required', onRequired)
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (mode === 'signup' && form.password !== form.confirm) return setError('Passwords do not match.')
    setBusy(true); setError(null)
    try {
      const u = mode === 'signup' ? await signup(form.email, form.password, form.name) : await login(form.email, form.password)
      setForm({ name: '', email: '', password: '', confirm: '' }); setUser(u); setState('open')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (state === 'open' && user) return <>{children(user)}</>
  if (state === 'loading') return <div className="gate"><div className="gate-spinner" aria-label="Loading" /></div>

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })
  return (
    <div className="gate">
      <form className="gate-card" onSubmit={submit}>
        <div className="gate-logo">✦</div>
        {state === 'unreachable' ? (
          <>
            <h1>Can't reach the server</h1>
            <p>{error}</p>
            <button type="button" className="btn btn-primary" onClick={boot}>Try again</button>
          </>
        ) : (
          <>
            <h1>{mode === 'signup' ? 'Create your account' : 'Welcome back'}</h1>
            <p>{mode === 'signup' ? 'Your documents and chats stay private to your account.' : 'Sign in to use AI Chat.'}</p>
            {mode === 'signup' && <input className="field" value={form.name} onChange={set('name')} placeholder="Name (optional)" autoComplete="name" aria-label="Name" />}
            <input className="field" type="email" value={form.email} onChange={set('email')} placeholder="Email" autoFocus autoComplete="email" aria-label="Email" required />
            <input className="field" type="password" value={form.password} onChange={set('password')} placeholder={mode === 'signup' ? 'Password (8+ characters)' : 'Password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} aria-label="Password" required />
            {mode === 'signup' && <input className="field" type="password" value={form.confirm} onChange={set('confirm')} placeholder="Confirm password" autoComplete="new-password" aria-label="Confirm password" required />}
            {error && <div className="gate-error" role="alert">{error}</div>}
            <button className="btn btn-primary" disabled={busy || !form.email.trim() || !form.password || (mode === 'signup' && !form.confirm)}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}</button>
            {mode === 'login' && (
              <details className="gate-forgot"><summary>Forgot password?</summary>
                <p>Signed-in users can change it from the sidebar. If you're locked out, ask the administrator to run <code>python -m app.users reset your@email</code> on the server.</p>
              </details>
            )}
            {(allowSignup || mode === 'signup') && (
              <button type="button" className="gate-switch" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(null) }}>
                {mode === 'login' ? 'New here? Create an account' : 'Have an account? Sign in'}
              </button>
            )}
          </>
        )}
      </form>
    </div>
  )
}

export default LoginGate
