export const invalidDisplayName = 'Enter a display name with 1–100 characters.'

export function validDisplayName(name: string): string | null {
  const displayName = name.trim()
  return displayName && displayName.length <= 100 ? displayName : null
}
