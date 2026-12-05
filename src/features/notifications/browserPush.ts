import { api } from '../../shared/api/client'
import type { PushSubscriptionBody } from '../../shared/api/types'

export type BrowserPushState = 'unsupported' | 'unavailable' | 'blocked' | 'off' | 'on'

const workerPath = '/sw.js'

function supported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

function decodeKey(value: string) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0))
}

function sameKey(subscription: PushSubscription, publicKey: string) {
  const current = subscription.options.applicationServerKey
  if (!current) return false
  const left = new Uint8Array(current)
  const right = decodeKey(publicKey)
  return left.length === right.length && left.every((byte, index) => byte === right[index])
}

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration(workerPath)
  return registration ? registration.pushManager.getSubscription() : null
}

function unsubscribeQuietly(subscription: PushSubscription) {
  return subscription.unsubscribe().catch(() => false)
}

async function register(subscription: PushSubscription) {
  try {
    await api.registerPush(subscription.toJSON() as PushSubscriptionBody)
  } catch (failure) {
    await unsubscribeQuietly(subscription)
    throw failure
  }
}

export async function readBrowserPush(signal?: AbortSignal): Promise<BrowserPushState> {
  if (!supported()) return 'unsupported'
  const publicKey = await api.pushKey(signal)
  if (!publicKey) return 'unavailable'
  if (Notification.permission === 'denied') return 'blocked'
  const subscription = await currentSubscription()
  if (!subscription) return 'off'
  if (Notification.permission !== 'granted' || !sameKey(subscription, publicKey)) {
    await unsubscribeQuietly(subscription)
    return 'off'
  }
  await register(subscription)
  return 'on'
}

export async function enableBrowserPush(): Promise<BrowserPushState> {
  const permission = await Notification.requestPermission()
  if (permission === 'denied') return 'blocked'
  if (permission !== 'granted') return 'off'
  const publicKey = await api.pushKey()
  if (!publicKey) return 'unavailable'
  const registration = await navigator.serviceWorker.register(workerPath)
  await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: decodeKey(publicKey),
  })
  await register(subscription)
  return 'on'
}

export async function disableBrowserPush(): Promise<BrowserPushState> {
  const subscription = await currentSubscription()
  if (subscription) {
    await api.removePush(subscription.endpoint)
    await subscription.unsubscribe()
  }
  return 'off'
}

export async function forgetBrowserPush(): Promise<void> {
  if (!supported()) return
  try {
    const subscription = await currentSubscription()
    if (!subscription) return
    await api.removePush(subscription.endpoint).catch(() => undefined)
    await unsubscribeQuietly(subscription)
  } catch {
    return
  }
}
