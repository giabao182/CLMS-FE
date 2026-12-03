import type { Geofence, Point, Position } from '../shared/api/types'
import { circlePoints, mapProjection } from '../shared/mapGeometry'

export function CoordinateMap({ location, geofence, onPick, focusPoint, draftPoints, showDraftPath = false }: {
  location: Position | null
  geofence: Geofence | null
  onPick?: (point: Point) => void
  focusPoint?: Point
  draftPoints?: Array<Point | null>
  showDraftPath?: boolean
}) {
  const boundary = geofence?.type === 'CIRCLE' ? circlePoints(geofence) : geofence?.points ?? []
  const markers = draftPoints?.flatMap((item, index) => (item ? [{ point: item, label: String(index + 1) }] : [])) ?? []
  const projection = mapProjection([
    ...boundary,
    ...markers.map((item) => item.point),
    ...(location ? [location] : []),
    ...(focusPoint ? [focusPoint] : []),
  ])
  if (!projection) return <p>No coordinates available. Enter a center or point to open the coordinate map.</p>
  const point = location ? projection.project(location) : null
  const projectedMarkers = markers.map((item) => ({ ...item, position: projection.project(item.point) }))
  return <div className="coordinate-map">
    <svg viewBox="0 0 640 360" role="img" aria-label="Coordinate map showing the saved area and last known device location"
      onClick={onPick ? (event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        if (!rect.width || !rect.height) return
        onPick(projection.unproject({ x: (event.clientX - rect.left) * 640 / rect.width, y: (event.clientY - rect.top) * 360 / rect.height }))
      } : undefined}>
      <rect width="640" height="360" fill="#f8fafc" />
      {Array.from({ length: 9 }, (_, index) => <path key={`x${index}`} d={`M ${index * 80} 0 V 360`} stroke="#e2e8f0" />)}
      {Array.from({ length: 5 }, (_, index) => <path key={`y${index}`} d={`M 0 ${index * 90} H 640`} stroke="#e2e8f0" />)}
      {boundary.length > 0 && <polygon points={boundary.map((position) => {
        const projected = projection.project(position)
        return `${projected.x},${projected.y}`
      }).join(' ')} fill="#2563eb20" stroke="#2563eb" strokeWidth="2" />}
      {showDraftPath && projectedMarkers.length > 1 && <polyline points={projectedMarkers.map(({ position }) => `${position.x},${position.y}`).join(' ')} fill="none" stroke="#1d4ed8" strokeWidth="2" strokeDasharray="6 4" />}
      {projectedMarkers.map(({ label, position }) => <g key={label}>
        <circle cx={position.x} cy={position.y} r="6" fill="#2563eb" stroke="white" strokeWidth="2" />
        <text x={Math.min(620, Math.max(8, position.x + 9))} y={Math.max(16, position.y - 8)} fontSize="12" fill="#1e3a8a">{label}</text>
      </g>)}
      {point && <g><circle cx={point.x} cy={point.y} r="8" fill="#475569" stroke="white" strokeWidth="3" /><text x={Math.min(450, Math.max(10, point.x + 12))} y={Math.max(20, point.y - 12)} fontSize="13" fill="#0f172a">Last known location</text></g>}
    </svg>
    <p className="muted">Coordinate view · north up · geographic coordinates{onPick ? ' · click to choose a point, or use the fields below' : ''}</p>
  </div>
}
