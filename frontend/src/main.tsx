import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import { ToastProvider } from './components/Toast'
import LoginGate from './components/LoginGate'
import './components/Modal.css'
import './layout.css'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <>
    <ToastProvider>
      <LoginGate>
        {(user) => <App key={user.id} user={user} />}
      </LoginGate>
    </ToastProvider>
  </>,
)

