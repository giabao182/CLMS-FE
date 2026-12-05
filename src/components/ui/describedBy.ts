export function describedBy(own: string | undefined, id: string, hint?: string, error?: string) {
  return [own, hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
}
