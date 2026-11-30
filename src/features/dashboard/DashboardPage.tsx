import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Bell, CircleAlert, Database, FlaskConical, MapPin, RotateCcw, Smartphone, Users } from 'lucide-react'
import { PageHeader } from '../../components/PageHeader'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { createMockDataset } from '../../shared/mocks/dataset'
import { ChildCard } from './ChildCard'
import { buildChildOverviews, buildSummary, formatTime, noun, plural } from './overview'
import styles from './DashboardPage.module.css'

type DataState = 'loaded' | 'loading' | 'error' | 'empty'

const DATA_STATES: ReadonlyArray<{ value: DataState; label: string }> = [
  { value: 'loaded', label: 'Loaded' },
  { value: 'loading', label: 'Loading' },
  { value: 'error', label: 'Load error' },
  { value: 'empty', label: 'No children' },
]

// Demo only: UI delay for "Try again". No request is sent.
const SIMULATED_RETRY_MS = 900

const shortcuts = [
  { title: 'Location tracking', description: 'Open the tracking map and geofence settings.', to: '/tracking', icon: MapPin },
  { title: 'Device linking', description: 'Manage links between children and devices.', to: '/devices', icon: Smartphone },
  { title: 'View alerts', description: 'Distinguish out-of-zone events from monitoring interruptions.', to: '/alerts', icon: Bell },
]

export function DashboardPage() {
  const [data] = useState(createMockDataset)
  const [dataState, setDataState] = useState<DataState>('loaded')
  const retryTimer = useRef<number | undefined>(undefined)
  const children = useMemo(() => buildChildOverviews(data), [data])
  const summary = useMemo(() => buildSummary(data), [data])

  useEffect(() => () => window.clearTimeout(retryTimer.current), [])

  const changeDataState = (next: DataState) => {
    window.clearTimeout(retryTimer.current)
    setDataState(next)
  }

  const retry = () => {
    changeDataState('loading')
    retryTimer.current = window.setTimeout(() => setDataState('loaded'), SIMULATED_RETRY_MS)
  }

  return (
    <>
      <PageHeader code="S04" title="Children overview"
        description="View your children, linked devices and monitoring information in one place."
        action={<ButtonLink to="/tracking"><MapPin size={18} aria-hidden="true" />Open tracking map</ButtonLink>} />

      <div className={styles.toolbar}>
        <p className={styles.mockNote}>
          <Database size={16} aria-hidden="true" />
          <span><strong>Mock data</strong> · demo scenario as of <time dateTime={data.asOf}>{formatTime(data.asOf)}</time>. Statuses are not live and do not show where anyone is today.</span>
        </p>
        <fieldset className={styles.stateControl}>
          <legend><FlaskConical size={14} aria-hidden="true" />Preview data state</legend>
          <div className={styles.stateOptions}>
            {DATA_STATES.map((option) => (
              <label key={option.value} className={styles.stateOption}>
                <input type="radio" name="dashboard-data-state" value={option.value}
                  checked={dataState === option.value} onChange={() => changeDataState(option.value)} />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <section aria-labelledby="children-title" aria-busy={dataState === 'loading'} className={styles.childrenSection}>
        <div className="section-heading">
          <h2 id="children-title">Your children</h2>
          {dataState === 'loaded' && <span className="muted">{plural(summary.children, 'child', 'children')}</span>}
        </div>

        {dataState === 'loaded' && <>
          <ul className={styles.summary} aria-label="Summary">
            <li><Users size={16} aria-hidden="true" /><strong>{summary.children}</strong> {noun(summary.children, 'child', 'children')}</li>
            <li><Smartphone size={16} aria-hidden="true" /><strong>{summary.linkedDevices}</strong> {noun(summary.linkedDevices, 'linked device')}</li>
            <li><MapPin size={16} aria-hidden="true" /><strong>{summary.monitoringOn}</strong> with monitoring on</li>
            <li><Bell size={16} aria-hidden="true" /><strong>{summary.unreadAlerts}</strong> {noun(summary.unreadAlerts, 'unread alert')} <ButtonLink to="/alerts" variant="secondary" className={styles.summaryLink} aria-label="View alerts">View</ButtonLink></li>
            {summary.unlinkedDevices > 0 && (
              <li><Smartphone size={16} aria-hidden="true" /><strong>{summary.unlinkedDevices}</strong> {summary.unlinkedDevices === 1 ? 'device is' : 'devices are'} not linked to a child <ButtonLink to="/devices" variant="secondary" className={styles.summaryLink} aria-label="Manage device links">Manage</ButtonLink></li>
            )}
          </ul>
          <ul className={styles.childGrid}>
            {children.map((overview) => <li key={overview.child.id}><ChildCard overview={overview} /></li>)}
          </ul>
        </>}

        {dataState === 'loading' && (
          <div className={styles.loading}>
            <p role="status">Loading children overview…</p>
            <ul className={styles.childGrid} aria-hidden="true">
              {[0, 1, 2].map((key) => <li key={key} className={styles.skeleton}><span /><span /><span /></li>)}
            </ul>
          </div>
        )}

        {dataState === 'error' && (
          <Card className={styles.stateCard} role="alert">
            <CircleAlert size={28} aria-hidden="true" className={styles.errorIcon} />
            <h3>Couldn’t load the children overview</h3>
            <p>Monitoring and location statuses are not shown because they could not be loaded. This does not mean any location is unknown.</p>
            <p className={styles.simulated}>Simulated demo response — no data was requested.</p>
            <Button variant="secondary" onClick={retry}><RotateCcw size={16} aria-hidden="true" />Try again</Button>
          </Card>
        )}

        {dataState === 'empty' && (
          <Card className={styles.stateCard}>
            <Users size={28} aria-hidden="true" className={styles.emptyIcon} />
            <h3>No children yet</h3>
            <p>No children are in this account yet. When children are added, they appear here with their linked devices and monitoring status.</p>
            <p className={styles.simulated}>Simulated empty account — the mock data has not changed.</p>
            <ButtonLink to="/devices">Go to device linking <ArrowRight size={16} aria-hidden="true" /></ButtonLink>
          </Card>
        )}
      </section>

      <section aria-labelledby="shortcuts-title" className="section-block">
        <div className="section-heading"><h2 id="shortcuts-title">Quick access</h2></div>
        <div className="shortcut-grid">{shortcuts.map(({ title, description, to, icon: Icon }) => (
          <Card key={to} className="shortcut-card"><Icon size={23} aria-hidden="true" /><h3>{title}</h3><p>{description}</p>
            <ButtonLink to={to} variant="secondary">Open page<span className={styles.srOnly}>: {title}</span> <ArrowRight size={16} aria-hidden="true" /></ButtonLink>
          </Card>
        ))}</div>
      </section>
    </>
  )
}
