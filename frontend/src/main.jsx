import { createRoot } from 'react-dom/client'
import './index.css'
import './App.css'
import './pages/complaints/ComplaintDetailPage.css'
import App from './app/App.jsx'
import { loadRolePermissions, refreshAuthRole } from './app/permissions.js'
import { apiFetch } from './app/api.js'

const root = createRoot(document.getElementById('root'))

async function startApp() {
  try {
    const response = await apiFetch('/api/session')
    if (response.ok) {
      const user = await response.json()
      if (user.authenticated) {
        localStorage.setItem('laporkita-auth', JSON.stringify({ email: user.email, name: user.name, role: user.role, role_id: user.role_id }))
        await Promise.all([loadRolePermissions(), refreshAuthRole()])
      } else {
        localStorage.removeItem('laporkita-auth')
      }
    } else {
      localStorage.removeItem('laporkita-auth')
    }
  } catch {
    localStorage.removeItem('laporkita-auth')
  }
  root.render(<App />)
}

startApp()
