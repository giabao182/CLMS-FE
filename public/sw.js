const timestampFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'medium', timeStyle: 'medium',
})

function formatTimestamp(value) {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? `${timestampFormat.format(date)} (GMT+7)` : 'Unavailable timestamp'
}

function readAlert(event) {
  try {
    const alert = event.data?.json()
    return alert && typeof alert.childId === 'string' && typeof alert.childName === 'string' ? alert : null
  } catch {
    return null
  }
}

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  const alert = readAlert(event)
  const title = alert ? `${alert.childName} is outside the allowed area` : 'A child is outside the allowed area'
  const body = alert
    ? `Location when the alert started: ${alert.lat}, ${alert.lon}\nReported ${formatTimestamp(alert.updatedAt)}`
    : 'Open CLMS to see the alert.'
  const url = alert ? `/dashboard/children/${encodeURIComponent(alert.childId)}` : '/dashboard'
  event.waitUntil(self.registration.showNotification(title, {
    body,
    tag: alert?.alertId ?? 'out-of-area-alert',
    requireInteraction: true,
    data: { url },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url ?? '/dashboard', self.location.origin).href
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const open = windows.find((client) => client.url === url)
    if (open) {
      await open.focus()
      return
    }
    await self.clients.openWindow(url)
  })())
})
