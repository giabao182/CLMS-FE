import type { Coordinates } from '../../shared/api/types'
import { coordinateProjection, mapHeight, mapWidth, type CoordinateViewport } from './coordinateProjection'
import styles from './ChildProfilePage.module.css'

const columns = [80, 160, 240, 320, 400, 480, 560]
const rows = [40, 110, 180, 250, 320]

function formatAxis(value: number, precision: number, positive: string, negative: string) {
  const absolute = Math.abs(value).toFixed(precision)
  return Number(absolute) === 0 ? '0°' : `${absolute}° ${value > 0 ? positive : negative}`
}

export function CoordinateMap({ location, viewport, fresh }: {
  location: Coordinates | null
  viewport: CoordinateViewport | null
  fresh: boolean
}) {
  const projection = coordinateProjection(viewport)
  const marker = location ? projection.project(location) : null
  const markerLabel = fresh ? 'Current location' : 'Last known location'
  const { precision } = projection

  return <svg className={styles.coordinateMap} viewBox={`0 0 ${mapWidth} ${mapHeight}`} role="img"
    aria-label={marker ? `Coordinate map, ${markerLabel.toLowerCase()}` : 'Coordinate map'}>
    <rect width={mapWidth} height={mapHeight} rx="12" fill="#eef5f8" />
    <g stroke="#b7cbd6" strokeWidth="1">
      {columns.map((x) => <line key={x} x1={x} y1="20" x2={x} y2="334" />)}
      {rows.map((y) => <line key={y} x1="58" y1={y} x2="616" y2={y} />)}
    </g>
    <g fill="#294558" fontSize="13">
      {columns.map((x) => <text key={x} x={x} y="351" textAnchor="middle">
        {formatAxis(projection.longitudeAt(x), precision, 'E', 'W')}
      </text>)}
      {rows.map((y) => {
        const latitude = projection.latitudeAt(y)
        return Math.abs(latitude) <= 90 && <text key={y} x="8" y={y - 4}>{formatAxis(latitude, precision, 'N', 'S')}</text>
      })}
      <text x="613" y="72" fontWeight="700" textAnchor="middle">N</text>
    </g>
    <path d="M607 49 L613 35 L619 49 L613 46 Z" fill="#294558" />
    {marker && <circle cx={marker.x} cy={marker.y} r="10" fill={fresh ? '#145faa' : '#526779'}
      stroke="white" strokeWidth="3" aria-label={`${markerLabel} marker`} />}
  </svg>
}
