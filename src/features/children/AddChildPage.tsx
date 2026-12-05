import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { useNavigate } from 'react-router'
import { childProfilePath } from '../../app/navigation'
import { PageHeader } from '../../components/PageHeader'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Notice } from '../../components/ui/Notice'
import { api, ApiError, errorText } from '../../shared/api/client'
import { useSession } from '../../shared/sessionContext'
import { invalidDisplayName, validDisplayName } from './displayName'
import styles from './AddChildPage.module.css'

export function AddChildPage() {
  const { addChild } = useSession()
  const navigate = useNavigate()
  const pending = useRef<AbortController | null>(null)
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState('')
  const [failure, setFailure] = useState('')
  const [creating, setCreating] = useState(false)

  useEffect(() => () => pending.current?.abort(), [])

  const create = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending.current) return
    const displayName = validDisplayName(name)
    setFailure('')
    if (!displayName) {
      setNameError(invalidDisplayName)
      return
    }

    const controller = new AbortController()
    pending.current = controller
    setNameError('')
    setCreating(true)
    try {
      const profile = await api.createChild(displayName, controller.signal)
      if (controller.signal.aborted) return
      void addChild(profile)
      navigate(childProfilePath(profile.id), { replace: true })
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof ApiError && error.status === 400) setNameError(invalidDisplayName)
      else setFailure(errorText(error))
      pending.current = null
      setCreating(false)
    }
  }

  return <>
    <PageHeader title="Add child" description="Enter your child's name. You can pair their device on the next page."
      action={<ButtonLink to="/dashboard" variant="secondary">Back to overview</ButtonLink>} />
    <Card>
      <form className={styles.form} noValidate onSubmit={(event) => void create(event)} aria-busy={creating}>
        <Input label="Display name" name="displayName" value={name} readOnly={creating} autoComplete="off"
          error={nameError} onChange={(event) => setName(event.target.value)} required />
        {failure && <Notice tone="danger" role="alert">{failure}</Notice>}
        <div className={styles.actions}>
          <Button type="submit" disabled={creating}>{creating ? 'Creating…' : 'Create profile'}</Button>
          <ButtonLink to="/dashboard" variant="secondary">Cancel</ButtonLink>
        </div>
      </form>
    </Card>
  </>
}
