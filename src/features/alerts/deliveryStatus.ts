import type { DeliveryStatus } from '../../shared/api/types'

const pushText = { WAITING: 'waiting to send', SENT: 'sent', FAILED: 'failed' } as const
const emailText = { WAITING: 'Email waiting to send', SENT: 'Email sent', FAILED: 'Email failed' } as const

export function deliveryStatusText({ push, email }: DeliveryStatus): string {
  const browser = `Browser notification: ${pushText[push]}`
  return email === null ? browser : `${browser} · ${emailText[email]}`
}
