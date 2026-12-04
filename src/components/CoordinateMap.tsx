import { useId, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import type { Geofence, Point, Position } from '../shared/api/types'
import { circlePoints, mapProjection } from '../shared/mapGeometry'
import { Button } from './ui/Button'
import styles from './CoordinateMap.module.css'

const mapWidth = 640
const mapHeight = 360
const directions = new Map([
  ['ArrowLeft', { x: -8, y: 0 }],
  ['ArrowRight', { x: 8, y: 0 }],
  ['ArrowUp', { x: 0, y: -8 }],
  ['ArrowDown', { x: 0, y: 8 }],
])

export function CoordinateMap({ location, fresh, geofence, onPick, disabled, draftCircle, draftPoints, showDraftPath = false }: {
  location: Position | null
  fresh: boolean
  geofence: Geofence | null
  onPick?: (point: Point) => void
  disabled?: boolean
  draftCircle?: Extract<Geofence, { type: 'CIRCLE' }>
  draftPoints?: Array<Point | null>
  showDraftPath?: boolean
}) {
  const instructions = useId()
  const svg = useRef<SVGSVGElement>(null)
  const [cursor, setCursor] = useState({ x: mapWidth / 2, y: mapHeight / 2 })
  const circle = geofence?.type === 'CIRCLE' ? circlePoints(geofence) : []
  const polygon = geofence?.type === 'POLYGON' ? geofence.points : []
  const projectionForSavedArea = () => mapProjection(location ? [location] : [], circle.length ? circle : polygon)
  const [pickerProjection, setPickerProjection] = useState(projectionForSavedArea)
  const markers = draftPoints?.flatMap((item, index) => (item ? [{ point: item, label: String(index + 1) }] : [])) ?? []
  if (!onPick && !location && !geofence) return null

  const projection = onPick ? pickerProjection : projectionForSavedArea()
  const boundary = circle.length ? projection.projectPath(circle) : projection.projectPath(polygon)
  const circleDraft = draftCircle ? circlePoints(draftCircle) : []
  const point = location ? projection.project(location) : null
  const markerPoints = markers.map((item) => item.point)
  const projectedMarkers = projection.projectPath(markerPoints)
  const draftLine = projectedMarkers.length === 4 ? [...projectedMarkers, projectedMarkers[0]] : projectedMarkers
  const pointList = (points: Array<{ x: number; y: number }>) => points.map(({ x, y }) => `${x},${y}`).join(' ')
  const fitDraft = () => {
    setPickerProjection(circleDraft.length ? mapProjection([], circleDraft) : mapProjection([], markerPoints))
    setCursor({ x: mapWidth / 2, y: mapHeight / 2 })
  }
  const fitSaved = () => {
    setPickerProjection(projectionForSavedArea())
    setCursor({ x: mapWidth / 2, y: mapHeight / 2 })
  }
  const markerLabel = fresh ? 'Current location' : 'Last known location'
  const moveCursor = (event: KeyboardEvent<HTMLButtonElement>) => {
    const movement = directions.get(event.key)
    if (!movement) return
    event.preventDefault()
    setCursor(({ x, y }) => ({
      x: Math.min(mapWidth, Math.max(0, x + movement.x)),
      y: Math.min(mapHeight, Math.max(0, y + movement.y)),
    }))
  }
  const choosePoint = (event: MouseEvent<HTMLButtonElement>) => {
    if (!onPick) return
    if (event.detail === 0) {
      onPick(projection.unproject(cursor))
      return
    }
    const transform = svg.current?.getScreenCTM()
    if (!transform) return
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse())
    onPick(projection.unproject({
      x: Math.min(mapWidth, Math.max(0, x)),
      y: Math.min(mapHeight, Math.max(0, y)),
    }))
  }

  const map = (
    <svg ref={svg} viewBox="0 0 640 360" role={onPick ? undefined : 'img'} aria-hidden={onPick ? true : undefined}
      aria-label={onPick ? undefined : point ? `Coordinate map, ${markerLabel.toLowerCase()}` : 'Coordinate map'}>
      <rect width="640" height="360" fill="#f8fafc" />
      {Array.from({ length: 9 }, (_, index) => <path key={`x${index}`} d={`M ${index * 80} 0 V 360`} stroke="#e2e8f0" />)}
      {Array.from({ length: 5 }, (_, index) => <path key={`y${index}`} d={`M 0 ${index * 90} H 640`} stroke="#e2e8f0" />)}
      {boundary.length > 0 && <polygon points={pointList(boundary)} fill="#2563eb20" stroke="#2563eb" strokeWidth="2" />}
      {circleDraft.length > 0 && <polygon points={pointList(projection.projectPath(circleDraft))} fill="none" stroke="#1d4ed8" strokeWidth="2" strokeDasharray="6 4" />}
      {showDraftPath && projectedMarkers.length > 1 && <polyline points={pointList(draftLine)} fill="none" stroke="#1d4ed8" strokeWidth="2" strokeDasharray="6 4" />}
      {projectedMarkers.map(({ x, y }, index) => <g key={markers[index].label}>
        <circle cx={x} cy={y} r="6" fill="#2563eb" stroke="white" strokeWidth="2" />
        <text x={Math.min(620, Math.max(8, x + 9))} y={Math.max(16, y - 8)} fontSize="12" fill="#1e3a8a">{markers[index].label}</text>
      </g>)}
      {point && <g><circle cx={point.x} cy={point.y} r="8" fill="#475569" stroke="white" strokeWidth="3" /><text x={Math.min(450, Math.max(10, point.x + 12))} y={Math.max(20, point.y - 12)} fontSize="13" fill="#0f172a">{markerLabel}</text></g>}
      {onPick && <g className={styles.cursor} transform={`translate(${cursor.x} ${cursor.y})`}>
        <circle r="9" fill="none" stroke="white" strokeWidth="5" />
        <circle r="9" fill="none" stroke="#0f172a" strokeWidth="2" />
        <path d="M -14 0 H 14 M 0 -14 V 14" stroke="#0f172a" strokeWidth="2" />
      </g>}
    </svg>
  )
  return <div className={styles.map}>
    {onPick ? <button type="button" className={styles.picker} aria-label="Choose a point on the map"
      aria-describedby={instructions} disabled={disabled} onKeyDown={moveCursor} onClick={choosePoint}>{map}</button> : map}
    <p id={instructions} className="muted">{onPick
      ? 'Click the map or use the arrow keys to move the cursor, then press Enter to choose a point. You can also enter coordinates below.'
      : 'Coordinate view, north up.'}</p>
    {onPick && <div className={styles.actions}>
      <Button type="button" variant="secondary" disabled={disabled || (!markers.length && !draftCircle)} onClick={fitDraft}>Fit draft</Button>
      <Button type="button" variant="secondary" disabled={disabled || (!location && !geofence)} onClick={fitSaved}>Fit saved area</Button>
      <Button type="button" variant="secondary" disabled={disabled} onClick={() => setPickerProjection(mapProjection([]))}>Show world view</Button>
    </div>}
  </div>
}
