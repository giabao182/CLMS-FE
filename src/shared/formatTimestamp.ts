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
  const part = Object.fromEntries(vietnamParts.formatToParts(date).map(({ type, value }) => [type, value]))
  return `${part.day} ${months[Number(part.month) - 1]} ${part.year}, ${part.hour}:${part.minute}:${part.second}`
}
