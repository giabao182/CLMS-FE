import type { SecondFactorProof } from '../../shared/api/types'

export const codeLength = 6
export const recoveryCodeMaxLength = 32

export function codeError(code: string): string {
  return new RegExp(`^[0-9]{${codeLength}}$`).test(code) ? '' : `Enter the ${codeLength}-digit code.`
}

export function recoveryCodeError(code: string): string {
  return code && code.length <= recoveryCodeMaxLength ? '' : 'Enter a recovery code.'
}

export function proofError(useRecovery: boolean, code: string): string {
  return useRecovery ? recoveryCodeError(code) : codeError(code)
}

export function proofOf(useRecovery: boolean, code: string): SecondFactorProof {
  return useRecovery ? { recoveryCode: code } : { code }
}

export function setupKeyGroups(key: string): string {
  return key.match(/.{1,4}/g)?.join(' ') ?? key
}
