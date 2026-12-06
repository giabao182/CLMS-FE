import { useCallback, useEffect, useRef, useState, type ReactNode, type SubmitEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Checkbox } from '../../components/ui/Checkbox'
import { Input } from '../../components/ui/Input'
import { Notice } from '../../components/ui/Notice'
import { api, ApiError, errorText } from '../../shared/api/client'
import type { ActiveAlert, ChildProfile, Pairing } from '../../shared/api/types'
import { ChildMonitoring } from './ChildMonitoring'
import { formatTimestamp } from './formatTimestamp'
import styles from './ChildProfilePage.module.css'

interface PairingError {
  message: string
  field?: 'code' | 'confirmation'
}

export function ChildDevice({ profile, nameForm, onUnavailable, onAlertChange }: {
  profile: ChildProfile
  nameForm: ReactNode
  onUnavailable: () => void
  onAlertChange: (alert: ActiveAlert | null) => void
}) {
  const { id, displayName } = profile
  const [pairing, setPairing] = useState<Pairing | null>()
  const [readError, setReadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [code, setCode] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState<PairingError | null>(null)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [unpairing, setUnpairing] = useState(false)
  const [unpairConfirmed, setUnpairConfirmed] = useState(false)
  const [unpairError, setUnpairError] = useState<PairingError | null>(null)
  const pending = useRef<AbortController | null>(null)
  const confirmError = error?.field === 'confirmation' ? error.message : undefined

  const acceptPairing = useCallback((saved: Pairing | null) => {
    setPairing(saved)
    setUnpairing(false)
    setUnpairConfirmed(false)
    if (!saved) return
    setCode('')
    setConfirmed(false)
    setError(null)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    api.pairing(id, controller.signal).then((saved) => {
      if (!controller.signal.aborted) acceptPairing(saved)
    }, (failure: unknown) => {
      if (controller.signal.aborted) return
      if (failure instanceof ApiError && failure.status === 404) onUnavailable()
      else setReadError(errorText(failure))
    })
    return () => {
      controller.abort()
      pending.current?.abort()
      pending.current = null
    }
  }, [acceptPairing, attempt, id, onUnavailable])

  const checkPairingAfterWrite = async (signal: AbortSignal, conflict: boolean) => {
    const conflictMessage = 'This child or device is already paired.'
    const retryMessage = conflict ? conflictMessage : 'No pairing was found. You can try the code again.'
    try {
      const saved = await api.pairing(id, signal)
      if (signal.aborted) return
      acceptPairing(saved)
      if (saved) {
        setNotice(conflict ? conflictMessage : 'Device paired.')
      } else {
        setError({ message: retryMessage })
      }
    } catch (failure) {
      if (signal.aborted) return
      if (failure instanceof ApiError && failure.status === 404) onUnavailable()
      else {
        setPairing(undefined)
        setReadError('Pairing could not be confirmed. Check pairing status before trying the code again.')
        setError({ message: retryMessage })
      }
    }
  }

  const redeem = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending.current || pairing !== null) return
    const normalized = code.trim().toUpperCase()
    if (!/^[0-9A-HJKMNP-TV-Z]{12}$/.test(normalized)) {
      setError({ field: 'code', message: 'Enter the 12-character pairing code.' })
      return
    }
    if (!confirmed) {
      setError({ field: 'confirmation', message: 'Confirm that the code is for the physical device carried by this child.' })
      return
    }

    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError(null)
    try {
      const saved = await api.pair(id, normalized, controller.signal)
      if (controller.signal.aborted) return
      acceptPairing(saved)
      setNotice('Device paired.')
    } catch (failure) {
      if (controller.signal.aborted) return
      const status = failure instanceof ApiError ? failure.status : undefined
      if (status === 404) onUnavailable()
      else if (status === 400) {
        setError({ field: 'code', message: 'This pairing code is invalid, expired, already used, or unavailable for this child.' })
      } else if (status === 401 || status === 403) setError({ message: errorText(failure) })
      else await checkPairingAfterWrite(controller.signal, status === 409)
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null
        setBusy(false)
      }
    }
  }

  const closeUnpairing = () => {
    setUnpairing(false)
    setUnpairConfirmed(false)
    setUnpairError(null)
  }

  const unpair = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending.current || !pairing) return
    if (!unpairConfirmed) {
      setUnpairError({ field: 'confirmation', message: `Confirm that you want to unpair the device from ${displayName}.` })
      return
    }

    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setUnpairError(null)
    setNotice('')
    try {
      await api.unpair(id, pairing.deviceId, controller.signal)
      if (controller.signal.aborted) return
      acceptPairing(null)
      setNotice('Device unpaired.')
    } catch (failure) {
      if (controller.signal.aborted) return
      const status = failure instanceof ApiError ? failure.status : undefined
      if (status === 404) onUnavailable()
      else if (status === 401 || status === 403) setUnpairError({ message: errorText(failure) })
      else await checkUnpairingAfterWrite(controller.signal, status === 409)
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null
        setBusy(false)
      }
    }
  }

  const checkUnpairingAfterWrite = async (signal: AbortSignal, conflict: boolean) => {
    try {
      const saved = await api.pairing(id, signal)
      if (signal.aborted) return
      acceptPairing(saved)
      if (!saved) setNotice('Device unpaired.')
      else setUnpairError({ message: conflict
        ? 'A different device is now paired. Check it before unpairing.'
        : 'The device could not be unpaired. Try again.' })
    } catch (failure) {
      if (signal.aborted) return
      if (failure instanceof ApiError && failure.status === 404) onUnavailable()
      else {
        setPairing(undefined)
        setReadError('Pairing could not be confirmed. Check pairing status before trying again.')
      }
    }
  }

  const unpairConfirmError = unpairError?.field === 'confirmation' ? unpairError.message : undefined

  const pairingCard = <Card>
      <h3>Paired device</h3>
      {readError && <>
        <Notice tone="warning" role="alert">{readError}</Notice>
        <Button variant="secondary" onClick={() => {
          setReadError('')
          setAttempt((value) => value + 1)
        }}>Check pairing status</Button>
      </>}
      {!readError && pairing === undefined && <p role="status">Loading pairing…</p>}
      {pairing && <dl className={styles.pairingDetails} aria-label="Pairing details">
        <dt>Status</dt><dd>Paired</dd>
        <dt>Paired at</dt><dd><time dateTime={pairing.pairedAt}>{formatTimestamp(pairing.pairedAt)}</time></dd>
      </dl>}
      {pairing && !unpairing && <Button variant="secondary" className={styles.alignStart} onClick={() => {
        setNotice('')
        setUnpairError(null)
        setUnpairing(true)
      }}>Unpair device</Button>}
      {pairing && unpairing && <form className={styles.form} noValidate aria-busy={busy} aria-label="Unpair device"
        onSubmit={(event) => void unpair(event)}>
        <h4>Unpair device</h4>
        <p>CLMS will stop using this device for {displayName}. The current location is cleared and any out-of-area alert closes.
          While monitoring is on, the status shows Unknown until a newly paired device sends a location.
          You will need a new pairing code to pair a device again.</p>
        <Checkbox name="confirmUnpairing" checked={unpairConfirmed} disabled={busy} required error={unpairConfirmError}
          label={`I confirm I want to unpair the device paired with ${displayName} on ${formatTimestamp(pairing.pairedAt)}.`}
          onChange={(event) => {
            setUnpairConfirmed(event.target.checked)
            setUnpairError(null)
          }} />
        {unpairError && !unpairError.field && <Notice tone="danger" role="alert">{unpairError.message}</Notice>}
        <div className={styles.actions}>
          <Button type="submit" disabled={busy}>{busy ? 'Unpairing…' : 'Unpair'}</Button>
          <Button variant="secondary" disabled={busy} onClick={closeUnpairing}>Cancel</Button>
        </div>
      </form>}
      {pairing && !unpairing && unpairError && <Notice tone="danger" role="alert">{unpairError.message}</Notice>}
      {pairing === null && <>
        <p>No device paired. Enter the single-use pairing code for the phone your child carries.</p>
        <form className={styles.form} noValidate aria-busy={busy} onSubmit={(event) => void redeem(event)}>
          <Input label="Pairing code" name="pairingCode" value={code} autoComplete="off" required disabled={busy}
            error={error?.field === 'code' ? error.message : undefined} onChange={(event) => {
              setCode(event.target.value)
              setError(null)
            }} />
          <Checkbox name="confirmPairing" checked={confirmed} disabled={busy} required error={confirmError}
            label={`I confirm this code is for the physical device carried by ${displayName}.`}
            onChange={(event) => {
              setConfirmed(event.target.checked)
              setError(null)
            }} />
          {error && !error.field && <Notice tone="danger" role="alert">{error.message}</Notice>}
          <Button type="submit" disabled={busy}>{busy ? 'Pairing…' : 'Pair device'}</Button>
        </form>
      </>}
      {notice && <Notice tone="success" role="status">{notice}</Notice>}
    </Card>

  return <ChildMonitoring childId={id} childName={displayName} pairedAt={pairing?.pairedAt ?? null} onUnavailable={onUnavailable} onAlertChange={onAlertChange}
    setup={<>{pairingCard}{nameForm}</>} />
}
