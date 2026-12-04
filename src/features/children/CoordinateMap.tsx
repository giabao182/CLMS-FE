import { useId, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import type { Coordinates } from '../../shared/api/types'
import { coordinateProjection, mapHeight, mapWidth, type CoordinateViewport, type MapPoint } from '../../shared/coordinateProjection'
import type { DraftOverlay } from '../geofences/geofenceDraft'
import styles from './ChildProfilePage.module.css'

const columns = [80, 160, 240, 320, 400, 480, 560]
const rows = [40, 110, 180, 250, 320]
const cursorStep = 8
const directions = new Map([
  ['ArrowLeft', { x: -cursorStep, y: 0 }],
  ['ArrowRight', { x: cursorStep, y: 0 }],
  ['ArrowUp', { x: 0, y: -cursorStep }],
  ['ArrowDown', { x: 0, y: cursorStep }],
])

function formatAxis(value: number, precision: number, positive: string, negative: string) {
  const absolute = Math.abs(value).toFixed(precision)
  return Number(absolute) === 0 ? '0°' : `${absolute}° ${value > 0 ? positive : negative}`
}

const pointList = (points: MapPoint[]) => points.map(({ x, y }) => `${x},${y}`).join(' ')
const clampToMap = ({ x, y }: MapPoint) => ({ x: Math.min(mapWidth, Math.max(0, x)), y: Math.min(mapHeight, Math.max(0, y)) })

export function CoordinateMap({ location, viewport, fresh, savedArea = null, draft = null, onPick, disabled = false }: {
  location: Coordinates | null
  viewport: CoordinateViewport | null
  fresh: boolean
  savedArea?: Coordinates[] | null
  draft?: DraftOverlay | null
  onPick?: (point: Coordinates) => void
  disabled?: boolean
}) {
  const instructions = useId()
  const svg = useRef<SVGSVGElement>(null)
  const [cursor, setCursor] = useState<MapPoint>({ x: mapWidth / 2, y: mapHeight / 2 })
  const [cursorText, setCursorText] = useState('')
  const projection = coordinateProjection(viewport)
  const marker = location ? projection.project(location) : null
  const markerLabel = fresh ? 'Current location' : 'Last known location'
  const { precision } = projection
  const saved = savedArea ? projection.projectPath(savedArea) : []
  const draftPath = draft ? projection.projectPath(draft.area) : []
  const draftMarkers = draft ? projection.projectPath(draft.markers.map(({ point }) => point)) : []

  const moveCursor = (event: KeyboardEvent<HTMLButtonElement>) => {
    const movement = directions.get(event.key)
    if (!movement) return
    event.preventDefault()
    const next = clampToMap({ x: cursor.x + movement.x, y: cursor.y + movement.y })
    const { lat, lon } = projection.unproject(next)
    setCursor(next)
    setCursorText(`Map cursor at ${lat.toFixed(6)}, ${lon.toFixed(6)}`)
  }
  const choosePoint = (event: MouseEvent<HTMLButtonElement>) => {
    if (!onPick) return
    if (event.detail === 0) {
      onPick(projection.unproject(cursor))
      return
    }
    const transform = svg.current?.getScreenCTM()
    if (!transform) return
    const point = clampToMap(new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse()))
    setCursor(point)
    onPick(projection.unproject(point))
  }

  const mapLabel = marker ? `Coordinate map, ${markerLabel.toLowerCase()}` : 'Coordinate map'
  const contents = [saved.length > 0 && 'saved geofence', draft && 'draft geofence'].filter(Boolean).join(' and ')
  const map = <svg ref={svg} className={styles.coordinateMap} viewBox={`0 0 ${mapWidth} ${mapHeight}`} role="img"
    aria-label={mapLabel}>
    <rect className={styles.mapBackground} width={mapWidth} height={mapHeight} rx="12" />
    <g className={styles.mapGrid} strokeWidth="1">
      {columns.map((x) => <line key={x} x1={x} y1="20" x2={x} y2="334" />)}
      {rows.map((y) => <line key={y} x1="58" y1={y} x2="616" y2={y} />)}
    </g>
    <g className={styles.mapLabel} fontSize="13">
      {columns.map((x) => <text key={x} x={x} y="351" textAnchor="middle">
        {formatAxis(projection.longitudeAt(x), precision, 'E', 'W')}
      </text>)}
      {rows.map((y) => {
        const latitude = projection.latitudeAt(y)
        return Math.abs(latitude) <= 90 && <text key={y} x="8" y={y - 4}>{formatAxis(latitude, precision, 'N', 'S')}</text>
      })}
      <text x="613" y="72" fontWeight="700" textAnchor="middle">N</text>
    </g>
    <path className={styles.mapLabel} d="M607 49 L613 35 L619 49 L613 46 Z" />
    {saved.length > 0 && <polygon className={styles.savedArea} points={pointList(saved)} strokeWidth="2"
      aria-label="Saved geofence" />}
    {draftPath.length > 1 && (draft?.closed
      ? <polygon className={styles.draftArea} points={pointList(draftPath)} strokeWidth="2" strokeDasharray="6 4"
        aria-label="Draft geofence" />
      : <polyline className={styles.draftArea} points={pointList(draftPath)} strokeWidth="2" strokeDasharray="6 4"
        aria-label="Draft geofence" />)}
    {draftMarkers.map(({ x, y }, index) => <g key={draft?.markers[index].label} className={styles.draftPoint}
      aria-label={`Draft point ${draft?.markers[index].label}`}>
      <circle cx={x} cy={y} r="6" strokeWidth="2" />
      <text x={Math.min(620, Math.max(8, x + 9))} y={Math.max(16, y - 8)} fontSize="12">{draft?.markers[index].label}</text>
    </g>)}
    {marker && <circle className={fresh ? styles.currentMarker : styles.lastKnownMarker}
      cx={marker.x} cy={marker.y} r="10" strokeWidth="3" aria-label={`${markerLabel} marker`} />}
    {onPick && <g className={styles.mapCursor} transform={`translate(${cursor.x} ${cursor.y})`}>
      <circle r="9" fill="none" strokeWidth="2" />
      <path d="M -14 0 H 14 M 0 -14 V 14" strokeWidth="2" />
    </g>}
  </svg>

  if (!onPick) return map
  return <>
    <button type="button" className={styles.mapPicker} aria-label={`${mapLabel}${contents ? `, showing the ${contents}` : ''}`}
      aria-describedby={instructions} disabled={disabled} onKeyDown={moveCursor} onClick={choosePoint}>{map}</button>
    <p id={instructions} className="muted">
      Click the map, or focus it and use the arrow keys and Enter, to set the selected geofence point.
    </p>
    <p className="muted" aria-live="polite">{cursorText}</p>
  </>
}
