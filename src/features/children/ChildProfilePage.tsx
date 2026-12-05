import { useCallback, useEffect, useLayoutEffect, useRef, useState, type SubmitEvent } from 'react'
import { useParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Notice } from '../../components/ui/Notice'
import { api, ApiError, errorText } from '../../shared/api/client'
import type { ActiveAlert, ChildProfile } from '../../shared/api/types'
import { useSession } from '../../shared/sessionContext'
import { usePublishProfileAlert } from '../alerts/profileAlert'
import { ChildDevice } from './ChildDevice'
import { invalidDisplayName, validDisplayName } from './displayName'
import styles from './ChildProfilePage.module.css'

type ProfileLoad = { phase: 'loading' } | { phase: 'ready'; profile: ChildProfile } | { phase: 'error'; error: unknown }

export function ChildProfilePage() {
  const { childId = '' } = useParams()
  return <ChildProfileEditor key={childId} childId={childId} />
}

function ChildProfileEditor({ childId }: { childId: string }) {
  const [load, setLoad] = useState<ProfileLoad>({ phase: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const publishAlert = usePublishProfileAlert()
  const profileName = load.phase === 'ready' ? load.profile.displayName : ''
  const syncAlert = useCallback((next: ActiveAlert | null) =>
    publishAlert({ childId, alert: next && { ...next, childName: profileName } }), [childId, profileName, publishAlert])
  useLayoutEffect(() => () => publishAlert(null), [publishAlert])
  const pendingSave = useRef<AbortController | null>(null)
  const { syncChild } = useSession()
  const markUnavailable = useCallback(() => {
    pendingSave.current?.abort()
    pendingSave.current = null
    setLoad({ phase: 'error', error: new ApiError(404) })
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    api.child(childId, controller.signal).then(
      (profile) => {
        if (!controller.signal.aborted) {
          setLoad({ phase: 'ready', profile })
          setName(profile.displayName)
        }
      },
      (error: unknown) => { if (!controller.signal.aborted) setLoad({ phase: 'error', error }) },
    )
    return () => {
      controller.abort()
      pendingSave.current?.abort()
      pendingSave.current = null
    }
  }, [attempt, childId])

  const save = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pendingSave.current) return
    const displayName = validDisplayName(name)
    setNotice('')
    if (!displayName) {
      setError(invalidDisplayName)
      return
    }

    const controller = new AbortController()
    pendingSave.current = controller
    setError('')
    setSaving(true)
    try {
      const profile = await api.renameChild(childId, displayName, controller.signal)
      if (!controller.signal.aborted) {
        setLoad({ phase: 'ready', profile })
        setName(profile.displayName)
        syncChild(profile)
        setNotice('Name saved.')
      }
    } catch (failure) {
      if (controller.signal.aborted) return
      if (failure instanceof ApiError && failure.status === 404) {
        setLoad({ phase: 'error', error: failure })
      } else {
        setError(failure instanceof ApiError && failure.status === 400 ? invalidDisplayName : errorText(failure))
      }
    } finally {
      if (pendingSave.current === controller) pendingSave.current = null
      if (!controller.signal.aborted) setSaving(false)
    }
  }

  return <>
    <PageHeader title={load.phase === 'ready' ? load.profile.displayName : 'Child profile'}
      description="Manage this profile, pair your child's device, see their location, and set up the allowed area and monitoring."
      action={<ButtonLink to="/dashboard" variant="secondary">Back to overview</ButtonLink>} />
    {load.phase === 'loading' && <p role="status">Loading child profile…</p>}
    {load.phase === 'error' && <Card>
      <Notice tone="danger" role="alert">{errorText(load.error)}</Notice>
      {!(load.error instanceof ApiError && load.error.status === 404) && <Button variant="secondary" onClick={() => {
        setLoad({ phase: 'loading' })
        setAttempt((value) => value + 1)
      }}>Try again</Button>}
    </Card>}
    {load.phase === 'ready' && <ChildDevice profile={load.profile} onUnavailable={markUnavailable} onAlertChange={syncAlert}
      nameForm={<Card>
        <h3>Profile name</h3>
        <form className={styles.form} noValidate onSubmit={(event) => void save(event)} aria-busy={saving}>
          <Input label="Display name" name="displayName" value={name} readOnly={saving}
            error={error} onChange={(event) => setName(event.target.value)} required />
          <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save name'}</Button>
          {notice && <Notice tone="success" role="status">{notice}</Notice>}
        </form>
      </Card>} />}
  </>
}
