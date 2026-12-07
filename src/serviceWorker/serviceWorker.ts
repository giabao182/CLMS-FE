import { formatTimestamp } from '../shared/formatTimestamp'

declare const self: ServiceWorkerGlobalScope

type OutOfAreaMessage = {
  kind?: 'OUT_OF_AREA'
  alertId: string
  childId: string
  childName: string
  lat: number
  lon: number
  updatedAt: string
}

type InterruptionMessage = {
  kind: 'GPS_LOSS'
  warningId: string
  childId: string
  childName: string
  lastUpdatedAt: string | null
  lat?: number | null
  lon?: number | null
}

type PushPayload = OutOfAreaMessage | InterruptionMessage

function readMessage(event: PushEvent): PushPayload | null {
  try {
    const message = event.data?.json()
    return message && typeof message.childId === 'string' && typeof message.childName === 'string' ? message : null
  } catch {
    return null
  }
}

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

function outOfAreaNotification(alert: OutOfAreaMessage | null) {
  return {
    title: alert ? `${alert.childName} is outside the allowed area` : 'A child is outside the allowed area',
    body: alert
      ? `Location when the alert started: ${alert.lat}, ${alert.lon}\nReported ${formatTimestamp(alert.updatedAt)}`
      : 'Open CLMS to see the alert.',
    tag: alert?.alertId ?? 'out-of-area-alert',
  }
}

function interruptionNotification(warning: InterruptionMessage) {
  const lastUpdate = warning.lastUpdatedAt ? `Last update ${formatTimestamp(warning.lastUpdatedAt)}.` : 'No location has been received.'
  const position = typeof warning.lat !== 'number' || typeof warning.lon !== 'number' ? [] : [`Last known location: ${warning.lat}, ${warning.lon}`]
  return {
    title: `Location updates stopped for ${warning.childName}`,
    body: [lastUpdate, ...position, `CLMS cannot tell where ${warning.childName} is now.`].join('\n'),
    tag: warning.warningId,
  }
}

self.addEventListener('push', (event) => {
  const message = readMessage(event)
  const { title, body, tag } = message?.kind === 'GPS_LOSS' ? interruptionNotification(message) : outOfAreaNotification(message)
  const url = message ? `/dashboard/children/${encodeURIComponent(message.childId)}` : '/dashboard'
  event.waitUntil(self.registration.showNotification(title, {
    body,
    tag,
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
