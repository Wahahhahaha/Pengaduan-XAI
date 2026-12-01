let sessionExpired = false

export async function apiFetch(input, init = {}) {
  const response = await fetch(input, { ...init, credentials: 'include' })
  if (response.ok && (input === '/api/session' || input === '/api/login' || input === '/api/register')) sessionExpired = false
  if (response.status === 401 && !sessionExpired) {
    sessionExpired = true
    localStorage.removeItem('laporkita-auth')
    window.dispatchEvent(new Event('laporkita-session-expired'))
  }
  return response
}

export function resetSessionExpired() {
  sessionExpired = false
}
