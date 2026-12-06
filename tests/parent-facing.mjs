export const excludedDetails = [
  { detail: 'screen code', pattern: /\bS\d{2}\b/ },
  { detail: 'course or assignment', pattern: /CNPMNC|Công nghệ phần mềm|Advanced Software Engineering|\bassignments?\b|shared foundation/i },
  { detail: 'Arduino', pattern: /\barduino\b/i },
  { detail: 'device or Thing ID', pattern: /\b(device|thing) ids?\b/i },
  { detail: 'localhost', pattern: /localhost|127\.0\.0\.1/i },
  { detail: 'server', pattern: /\bservers?\b/i },
  { detail: 'demo', pattern: /\bdemos?\b/i },
  { detail: 'geofence', pattern: /\bgeofences?\b/i, renderedOnly: true },
  { detail: 'sign-in jargon', pattern: /\b(mfa|totp|otp|2fa|secret)\b/i, renderedOnly: true },
]

export function excludedIn(text, { source = false } = {}) {
  return excludedDetails
    .filter(({ renderedOnly, pattern }) => !(source && renderedOnly) && pattern.test(text))
    .map(({ detail }) => detail)
}
