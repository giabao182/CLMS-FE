import { useSearchParams } from 'react-router'
import { useSession } from '../../shared/sessionContext'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { ChildPanel } from './ChildPanel'

export type ChildPage = 'dashboard' | 'tracking' | 'geofences' | 'devices' | 'alerts'

export function ChildWorkspace({ page }: { page: ChildPage }) {
  const session = useSession()
  const [params, setParams] = useSearchParams()
  const requested = params.get('child')
  const selected = requested ? session.children.find((child) => child.id === requested) : session.children[0]
  const select = (id: string) => setParams({ child: id })
  return <>
    {session.children.length === 0 ? <Card>
      {requested && <p role="alert" className="field-error">This child profile is unavailable for your account.</p>}
      <h2>No child profiles</h2><p>Ask the demo team to prepare child profiles for this account.</p><Button variant="secondary" onClick={() => void session.refresh().catch(() => {})}>Refresh profiles</Button>
    </Card> : <>
      <div className="field child-selector"><label htmlFor="selected-child">Child profile</label>
        <select id="selected-child" className="input" value={selected?.id ?? ''} onChange={(event) => select(event.target.value)}>
          {!selected && <option value="">Unavailable profile</option>}
          {session.children.map((child) => <option key={child.id} value={child.id}>{child.displayName}</option>)}
        </select>
      </div>
      {selected ? <ChildPanel key={`${page}-${selected.id}`} id={selected.id} page={page} />
        : <Card><p role="alert">This child profile is unavailable for your account. Select one of your profiles.</p></Card>}
    </>}
  </>
}
