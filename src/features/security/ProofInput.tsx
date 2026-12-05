import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { codeLength, recoveryCodeMaxLength } from './codes'

type CodeInputProps = { value: string; onChange: (value: string) => void; readOnly: boolean; autoFocus?: boolean }

export function CodeInput({ value, onChange, readOnly, autoFocus }: CodeInputProps) {
  return <Input key="code" label="Code from the app" name="code" inputMode="numeric" autoComplete="one-time-code"
    maxLength={codeLength} autoFocus={autoFocus} value={value} onChange={(event) => onChange(event.target.value.trim())}
    readOnly={readOnly} required />
}

export function ProofInput({ useRecovery, ...props }: CodeInputProps & { useRecovery: boolean }) {
  if (!useRecovery) return <CodeInput {...props} />
  return <Input key="recovery" label="Recovery code" name="recoveryCode" autoComplete="off" maxLength={recoveryCodeMaxLength}
    autoFocus={props.autoFocus} value={props.value} onChange={(event) => props.onChange(event.target.value.trim())}
    readOnly={props.readOnly} required />
}

export function ProofSwitch({ useRecovery, disabled, onSwitch }: { useRecovery: boolean; disabled: boolean; onSwitch: () => void }) {
  return <Button variant="secondary" disabled={disabled} onClick={onSwitch}>
    {useRecovery ? 'Use a code from the app' : 'Use a recovery code'}
  </Button>
}
