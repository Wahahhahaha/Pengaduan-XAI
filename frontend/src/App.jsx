import { useEffect, useState } from 'react'
import { RouterProvider } from 'react-router-dom'
import { router } from './router'
import { apiFetch } from './app/api'

export default function App() {
  const [sessionReady, setSessionReady] = useState(false)
  useEffect(() => {
    let active = true
    apiFetch('/api/session').then(async response => {
      if (!active) return
      if (!response.ok) { localStorage.removeItem('laporkita-auth'); return }
      const user = await response.json()
      localStorage.setItem('laporkita-auth', JSON.stringify({ email: user.email, name: user.name, role: user.role, role_id: user.role_id }))
    }).catch(() => {
      if (active) localStorage.removeItem('laporkita-auth')
    }).finally(() => { if (active) setSessionReady(true) })
    return () => { active = false }
  }, [])
  return sessionReady ? <RouterProvider router={router} /> : <div className="empty-chart">Checking your session…</div>
}
