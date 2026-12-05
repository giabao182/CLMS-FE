export function codeError(code: string): string {
  return /^[0-9]{6}$/.test(code) ? '' : 'Enter the 6-digit code.'
}

export function recoveryCodeError(code: string): string {
  return code && code.length <= 32 ? '' : 'Enter a recovery code.'
}

export function setupKeyGroups(key: string): string {
  return key.match(/.{1,4}/g)?.join(' ') ?? key
}
