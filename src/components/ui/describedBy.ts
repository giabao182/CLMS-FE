export function describedBy({ id, own, hint, error }: { id: string; own?: string; hint?: string; error?: string }) {
  return [own, hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
}
