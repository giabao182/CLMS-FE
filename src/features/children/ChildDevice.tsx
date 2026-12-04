import { useCallback, useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { api, ApiError, errorText } from '../../shared/api/client'
import type { ActiveAlert, ChildProfile, Pairing } from '../../shared/api/types'
import { ChildMonitoring } from './ChildMonitoring'
import { formatTimestamp } from './formatTimestamp'
import styles from './ChildProfilePage.module.css'

interface PairingError {
  message: string
  field?: 'code' | 'confirmation'
}

export function ChildDevice({ profile, onUnavailable, onAlertChange }: {
  profile: ChildProfile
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
  const pending = useRef<AbortController | null>(null)
  const confirmationErrorId = useId()
  const confirmError = error?.field === 'confirmation' ? error.message : undefined

  const acceptPairing = useCallback((saved: Pairing | null) => {
    setPairing(saved)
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
      setError({ field: 'code', message: 'Enter the 12-character pairing code supplied by the demo team.' })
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

  return <>
    <Card>
      <h2>Paired device</h2>
      {readError && <>
        <p role="alert">{readError}</p>
        <Button variant="secondary" onClick={() => {
          setReadError('')
          setAttempt((value) => value + 1)
        }}>Check pairing status</Button>
      </>}
      {!readError && pairing === undefined && <p role="status">Loading pairing…</p>}
      {pairing && <dl className={styles.pairingDetails} aria-label="Pairing details">
        <dt>Device ID</dt><dd>{pairing.deviceId}</dd>
        <dt>Thing ID</dt><dd>{pairing.thingId}</dd>
        <dt>Paired at</dt><dd><time dateTime={pairing.pairedAt}>{formatTimestamp(pairing.pairedAt)}</time></dd>
      </dl>}
      {pairing === null && <>
        <p>No device paired. Ask the demo team for a single-use code for this child.</p>
        <form className={styles.form} noValidate aria-busy={busy} onSubmit={(event) => void redeem(event)}>
          <Input label="Pairing code" name="pairingCode" value={code} autoComplete="off" required disabled={busy}
            error={error?.field === 'code' ? error.message : undefined} onChange={(event) => {
              setCode(event.target.value)
              setError(null)
            }} />
          <div>
            <label><input type="checkbox" name="confirmPairing" checked={confirmed} disabled={busy} required
              aria-invalid={confirmError ? true : undefined} aria-describedby={confirmError ? confirmationErrorId : undefined}
              onChange={(event) => {
                setConfirmed(event.target.checked)
                setError(null)
              }} /> I confirm this code is for the physical device carried by {displayName}.</label>
            {confirmError && <p id={confirmationErrorId} role="alert" className="field-error">{confirmError}</p>}
          </div>
          {error && !error.field && <p role="alert" className="field-error">{error.message}</p>}
          <Button type="submit" disabled={busy}>{busy ? 'Pairing…' : 'Pair device'}</Button>
        </form>
      </>}
      {notice && <p role="status">{notice}</p>}
    </Card>
    <ChildMonitoring childId={id} paired={Boolean(pairing)} onUnavailable={onUnavailable} onAlertChange={onAlertChange} />
  </>
}
