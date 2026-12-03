const timestampFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'medium', timeStyle: 'medium',
})

export function formatTimestamp(value: string) {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? `${timestampFormat.format(date)} (GMT+7)` : 'Unavailable timestamp'
}
