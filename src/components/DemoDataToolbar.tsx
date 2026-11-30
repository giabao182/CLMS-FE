import type { ReactNode } from 'react'
import { CircleAlert, Database, FlaskConical, RotateCcw, type LucideIcon } from 'lucide-react'
import { formatTime } from '../shared/format'
import type { Timestamp } from '../shared/domain/types'
import type { DataState } from '../shared/useDemoDataState'
import { Button } from './ui/Button'
import { Card } from './ui/Card'
import styles from './DemoDataToolbar.module.css'

interface DemoDataToolbarProps {
  asOf: Timestamp
  radioName: string
  dataState: DataState
  emptyLabel: string
  extraNote?: string
  isModified?: boolean
  onReset?: () => void
  onChangeDataState: (next: DataState) => void
}

/** Shared mock-data notice, optional reset action, and UI state preview selector. */
export function DemoDataToolbar({
  asOf,
  radioName,
  dataState,
  emptyLabel,
  extraNote,
  isModified = false,
  onReset,
  onChangeDataState,
}: DemoDataToolbarProps) {
  const options: ReadonlyArray<{ value: DataState; label: string }> = [
    { value: 'loaded', label: 'Loaded' },
    { value: 'loading', label: 'Loading' },
    { value: 'error', label: 'Load error' },
    { value: 'empty', label: emptyLabel },
  ]

  return (
    <div className={styles.toolbar}>
      <div className={styles.mockBanner}>
        <p className={styles.mockText}>
          <Database size={16} aria-hidden="true" />
          <span>
            <strong>Mock data</strong> · <time dateTime={asOf}>{formatTime(asOf)}</time>
            {' '}· Local preview only
          </span>
        </p>
        {onReset && isModified && (
          <Button
            variant="secondary"
            className={styles.resetButton}
            onClick={onReset}
          >
            <RotateCcw size={14} aria-hidden="true" />
            Reset mock data
          </Button>
        )}
      </div>

      <details className="demo-controls">
        <summary>Demo controls</summary>
        <fieldset className={styles.stateControl}>
        <legend>
          <FlaskConical size={14} aria-hidden="true" />
          Preview data state
        </legend>
        <div className={styles.stateOptions}>
          {options.map((option) => (
            <label key={option.value} className={styles.stateOption}>
              <input
                type="radio"
                name={radioName}
                value={option.value}
                checked={dataState === option.value}
                onChange={() => onChangeDataState(option.value)}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
        </fieldset>
        {extraNote && <p className="muted">{extraNote}</p>}
      </details>
    </div>
  )
}

export function DemoLoadingState({ label }: { label: string }) {
  return (
    <div className={styles.loadingWrap}>
      <p role="status">{label}</p>
      <ul className={styles.skeletonGrid} aria-hidden="true">
        {[0, 1, 2].map((key) => (
          <li key={key} className={styles.skeletonCard}>
            <span />
            <span />
            <span />
          </li>
        ))}
      </ul>
    </div>
  )
}

export function DemoErrorState({
  title,
  description,
  onRetry,
}: {
  title: string
  description: string
  onRetry: () => void
}) {
  return (
    <Card className={styles.stateCard} role="alert">
      <CircleAlert size={28} aria-hidden="true" className={styles.errorIcon} />
      <h2>{title}</h2>
      <p>{description}</p>
      <p className={styles.simulatedNote}>
        Simulated demo response — no backend request was sent.
      </p>
      <Button variant="secondary" onClick={onRetry}>
        <RotateCcw size={16} aria-hidden="true" />
        Try again
      </Button>
    </Card>
  )
}

export function DemoEmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <Card className={styles.stateCard}>
      <Icon size={28} aria-hidden="true" className={styles.emptyIcon} />
      <h2>{title}</h2>
      <p>{description}</p>
      <p className={styles.simulatedNote}>
        Simulated empty state — the underlying mock dataset has not changed.
      </p>
      {action}
    </Card>
  )
}
