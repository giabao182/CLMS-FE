const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const vietnamParts = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: 'numeric',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

export function formatTimestamp(value: string) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return 'Unavailable timestamp'
  const parts = Object.fromEntries(vietnamParts.formatToParts(date).map(({ type, value }) => [type, value]))
  return `${parts.day} ${months[Number(parts.month) - 1]} ${parts.year}, ${parts.hour}:${parts.minute}:${parts.second}`
}
