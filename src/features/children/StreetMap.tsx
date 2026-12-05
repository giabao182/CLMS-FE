import 'leaflet/dist/leaflet.css'
import { divIcon, type LatLng, type LeafletEvent, type Map as LeafletMap, type Marker as LeafletMarker, type Path } from 'leaflet'
import { useEffect, useId, useRef, useState } from 'react'
import { CircleMarker, MapContainer, Marker, Polygon, Polyline, TileLayer, Tooltip, useMapEvents } from 'react-leaflet'
import { Button } from '../../components/ui/Button'
import type { Coordinates } from '../../shared/api/types'
import { bearingDegrees, destinationPoint, eastBearing, wrapLongitude } from '../../shared/geofenceGeometry'
import { centerTarget, initialView, mapPath, mapPoint, markerLabel, tileSettings, type MapView } from '../../shared/streetMapView'
import type { DraftOverlay } from '../geofences/geofenceDraft'
import styles from './StreetMap.module.css'

const tiles = tileSettings(import.meta.env.VITE_CLMS_TILE_URL)
const toLatLng = ({ lat, lon }: Coordinates): [number, number] => [lat, lon]
const fromLatLng = ({ lat, lng }: LatLng): Coordinates => ({ lat, lon: wrapLongitude(lng) })
const withAttribute = (name: string, value: string) =>
  ({ add: (event: LeafletEvent) => (event.target as Path | LeafletMarker).getElement()?.setAttribute(name, value) })
const labelled = (name: string) => withAttribute('aria-label', name)
const doubleClickWindowMs = 250
const handleIcon = (name: 'center' | 'edge') => divIcon({
  className: `${styles.handle} ${name === 'center' ? styles.centerHandle : styles.edgeHandle}`,
  html: `<span data-handle="${name}"></span>`,
  iconSize: [44, 44],
})
const handleIcons = { center: handleIcon('center'), edge: handleIcon('edge') }
const handleEvents = { ...withAttribute('aria-hidden', 'true'), click: () => undefined }
const edgeOnTop = 1000

export interface CircleEditing {
  center: Coordinates
  radiusMeters: number
  revision: number
  onMoveCenter: (point: Coordinates) => void
  onMoveEdge: (point: Coordinates) => void
}

function CircleHandles({ circle, bearing, onTurn, reference, disabled }: {
  circle: CircleEditing
  bearing: number
  onTurn: (degrees: number) => void
  reference?: number
  disabled: boolean
}) {
  const { center, radiusMeters, onMoveCenter, onMoveEdge } = circle
  const position = (point: Coordinates) => toLatLng(mapPoint(point, reference))
  const dragged = (event: LeafletEvent) => fromLatLng((event.target as LeafletMarker).getLatLng())
  const moveEdge = (event: LeafletEvent) => {
    const point = dragged(event)
    onTurn(bearingDegrees(center, point))
    onMoveEdge(point)
  }
  return <>
    <Marker position={position(center)} icon={handleIcons.center} draggable={!disabled} keyboard={false} autoPan={false}
      eventHandlers={{ ...handleEvents, drag: (event) => onMoveCenter(dragged(event)) }} />
    <Marker position={position(destinationPoint(center, radiusMeters, bearing))} icon={handleIcons.edge} draggable={!disabled}
      keyboard={false} autoPan={false} zIndexOffset={edgeOnTop} eventHandlers={{ ...handleEvents, drag: moveEdge }} />
  </>
}

const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches

function showView(map: LeafletMap, view: MapView) {
  if ('bounds' in view) map.fitBounds(view.bounds.map(toLatLng), { padding: [24, 24], maxZoom: 17, animate })
  else map.setView(toLatLng(view.center), view.zoom, { animate })
}

function MapEvents({ onPick, onCenter }: { onPick: (point: Coordinates) => void; onCenter: (text: string) => void }) {
  const pendingClick = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(pendingClick.current), [])
  const map = useMapEvents({
    click: (event) => {
      window.clearTimeout(pendingClick.current)
      const point = fromLatLng(event.latlng)
      pendingClick.current = window.setTimeout(() => onPick(point), doubleClickWindowMs)
    },
    dblclick: () => window.clearTimeout(pendingClick.current),
    keydown: (event) => {
      if (event.originalEvent.key === 'Enter') onPick(fromLatLng(map.getCenter()))
    },
    moveend: () => {
      if (document.activeElement !== map.getContainer()) return
      const { lat, lon } = fromLatLng(map.getCenter())
      onCenter(`Map center at ${lat.toFixed(6)}, ${lon.toFixed(6)}`)
    },
  })
  return null
}

export function StreetMap({ location, fresh, ready, savedArea = null, draft = null, circle = null, onPick, disabled = false }: {
  location: Coordinates | null
  fresh: boolean
  ready: boolean
  savedArea?: Coordinates[] | null
  draft?: DraftOverlay | null
  circle?: CircleEditing | null
  onPick?: (point: Coordinates) => void
  disabled?: boolean
}) {
  const instructions = useId()
  const [map, setMap] = useState<LeafletMap | null>(null)
  const [centerText, setCenterText] = useState('')
  const [edgeBearing, setEdgeBearing] = useState({ revision: -1, degrees: eastBearing })
  const bearing = circle && edgeBearing.revision === circle.revision ? edgeBearing.degrees : eastBearing
  const framed = useRef(false)
  const label = markerLabel(fresh)
  const contents = [savedArea && 'saved allowed area', draft && 'draft allowed area'].filter(Boolean).join(' and ')
  const mapLabel = `Street map${location ? `, ${label.toLowerCase()}` : ''}${contents ? `, showing the ${contents}` : ''}`
  const reference = (savedArea?.[0] ?? location ?? draft?.markers[0]?.point)?.lon
  const framingPoints = [...(savedArea ?? []), ...(location ? [location] : [])]
  const framingKey = JSON.stringify(framingPoints)

  useEffect(() => {
    if (!map || !ready || framed.current) return
    const points: Coordinates[] = JSON.parse(framingKey)
    if (points.length === 0) return
    framed.current = true
    showView(map, initialView(points))
  }, [framingKey, map, ready])

  useEffect(() => {
    if (!map) return
    const container = map.getContainer()
    container.setAttribute('aria-label', mapLabel)
    container.setAttribute('role', onPick ? 'application' : 'img')
    if (onPick) container.setAttribute('aria-describedby', instructions)
    container.toggleAttribute('aria-disabled', disabled)
  }, [disabled, instructions, map, mapLabel, onPick])

  const pick = (point: Coordinates) => {
    if (!disabled) onPick?.(point)
  }
  const frame = (points: Coordinates[]) => map && showView(map, initialView(points, reference))
  const draftPath = draft ? mapPath(draft.area, reference).map(toLatLng) : []
  const draftProps = {
    eventHandlers: labelled('Draft allowed area'),
    pathOptions: { className: styles.draftArea, dashArray: '6 4', interactive: false },
  }

  return <div className={styles.streetMap}>
    <div className={styles.mapFrame}>
      <MapContainer ref={setMap} className={styles.mapCanvas} center={[0, 0]} zoom={2} maxZoom={tiles.maxZoom}
        scrollWheelZoom={false} worldCopyJump={false} zoomAnimation={animate} fadeAnimation={animate} markerZoomAnimation={animate}>
        <TileLayer url={tiles.url} attribution={tiles.attribution} maxZoom={tiles.maxZoom} />
        {savedArea && <Polygon positions={mapPath(savedArea, reference).map(toLatLng)} eventHandlers={labelled('Saved allowed area')}
          pathOptions={{ className: styles.savedArea, interactive: false }} />}
        {draftPath.length > 1 && (draft?.closed
          ? <Polygon key="closed" positions={draftPath} {...draftProps} />
          : <Polyline key="open" positions={draftPath} {...draftProps} />)}
        {draft?.markers.map(({ point, label: pointLabel }) => <CircleMarker key={pointLabel} center={toLatLng(mapPoint(point, reference))} radius={6}
          eventHandlers={labelled(`Draft point ${pointLabel}`)} pathOptions={{ className: styles.draftPoint, interactive: false }}>
          <Tooltip permanent direction="right" offset={[8, 0]} className={styles.draftLabel}>{pointLabel}</Tooltip>
        </CircleMarker>)}
        {location && <CircleMarker key={label} center={toLatLng(mapPoint(location, reference))} radius={10} eventHandlers={labelled(`${label} marker`)}
          pathOptions={{ className: fresh ? styles.currentMarker : styles.lastKnownMarker, weight: 3, interactive: false }} />}
        {circle && <CircleHandles circle={circle} bearing={bearing} reference={reference} disabled={disabled}
          onTurn={(degrees) => setEdgeBearing({ revision: circle.revision, degrees })} />}
        {onPick && <MapEvents onPick={pick} onCenter={setCenterText} />}
      </MapContainer>
      {onPick && <span className={styles.crosshair} aria-hidden="true" />}
    </div>
    {onPick && <>
      <p id={instructions} className="muted">
        Click the map to set the selected point of the allowed area, or focus the map, move it with the arrow keys, and press Enter to set the point under the center crosshair. For a circle, drag the center handle to move it and the edge handle to change its radius, or type exact values in the fields.
      </p>
      <p className="muted" aria-live="polite">{centerText}</p>
    </>}
    <div className={styles.actions}>
      <Button variant="secondary" disabled={!location} onClick={() => {
        if (map && location) showView(map, centerTarget(mapPoint(location, reference), map.getZoom()))
      }}>Center on latest location</Button>
      <Button variant="secondary" disabled={!draft}
        onClick={() => draft && frame(draft.area.length ? draft.area : draft.markers.map(({ point }) => point))}>
        Fit draft
      </Button>
      <Button variant="secondary" disabled={framingPoints.length === 0} onClick={() => frame(framingPoints)}>
        Fit location and allowed area
      </Button>
      <Button variant="secondary" onClick={() => map && showView(map, initialView([]))}>Show world view</Button>
    </div>
  </div>
}
