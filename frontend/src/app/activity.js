import { apiFetch } from './api'

let coordinates = null
let locationRequested = false

export function requestLocation() {
  if (locationRequested || !navigator.geolocation) return
  locationRequested = true
  navigator.geolocation.getCurrentPosition(
    position => { coordinates = { latitude: position.coords.latitude, longitude: position.coords.longitude }; recordActivity('Location permission granted') },
    () => { recordActivity('Location unavailable or permission denied') },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
  )
}

export function recordActivity(action) {
  let auth = null
  try { auth = JSON.parse(localStorage.getItem('laporkita-auth') || 'null') } catch { /* invalid session */ }
  if (!auth?.email) return Promise.resolve()
  return apiFetch('/api/activity-logs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ actor: auth.email, action, ...coordinates }), keepalive: true }).catch(() => {})
}
