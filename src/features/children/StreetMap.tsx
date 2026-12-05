import 'leaflet/dist/leaflet.css'
import type { LatLng, LeafletEvent, Map as LeafletMap, Path } from 'leaflet'
import { useEffect, useId, useRef, useState } from 'react'
import { CircleMarker, MapContainer, Polygon, Polyline, TileLayer, Tooltip, useMapEvents } from 'react-leaflet'
import { Button } from '../../components/ui/Button'
import type { Coordinates } from '../../shared/api/types'
import { wrapLongitude } from '../../shared/geofenceGeometry'
import { centerTarget, initialView, mapPath, markerLabel, tileSettings, type MapView } from '../../shared/streetMapView'
import type { DraftOverlay } from '../geofences/geofenceDraft'
import styles from './ChildProfilePage.module.css'

const tiles = tileSettings(import.meta.env.VITE_CLMS_TILE_URL)
const toLatLng = ({ lat, lon }: Coordinates): [number, number] => [lat, lon]
const fromLatLng = ({ lat, lng }: LatLng): Coordinates => ({ lat, lon: wrapLongitude(lng) })
const labelled = (name: string) => ({ add: (event: LeafletEvent) => (event.target as Path).getElement()?.setAttribute('aria-label', name) })

function showView(map: LeafletMap, view: MapView) {
  if ('bounds' in view) map.fitBounds(view.bounds.map(toLatLng), { padding: [24, 24], maxZoom: 17 })
  else map.setView(toLatLng(view.center), view.zoom)
}

function MapEvents({ onPick, onCenter }: { onPick: (point: Coordinates) => void; onCenter: (text: string) => void }) {
  const map = useMapEvents({
    click: (event) => onPick(fromLatLng(event.latlng)),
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

export function StreetMap({ location, fresh, ready, savedArea = null, draft = null, onPick, disabled = false }: {
  location: Coordinates | null
  fresh: boolean
  ready: boolean
  savedArea?: Coordinates[] | null
  draft?: DraftOverlay | null
  onPick?: (point: Coordinates) => void
  disabled?: boolean
}) {
  const instructions = useId()
  const [map, setMap] = useState<LeafletMap | null>(null)
  const [centerText, setCenterText] = useState('')
  const framed = useRef(false)
  const label = markerLabel(fresh)
  const contents = [savedArea && 'saved geofence', draft && 'draft geofence'].filter(Boolean).join(' and ')
  const mapLabel = `Street map${location ? `, ${label.toLowerCase()}` : ''}${contents ? `, showing the ${contents}` : ''}`
  const known = [...(savedArea ?? []), ...(location ? [location] : [])]
  const knownKey = JSON.stringify(known)

  useEffect(() => {
    if (!map || !ready || framed.current) return
    const points: Coordinates[] = JSON.parse(knownKey)
    if (points.length === 0) return
    framed.current = true
    showView(map, initialView(points))
  }, [knownKey, map, ready])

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
  const fit = (points: Coordinates[]) => map && showView(map, initialView(points))
  const draftPath = draft ? mapPath(draft.area) : []

  return <div className={styles.streetMap}>
    <div className={styles.mapFrame}>
      <MapContainer ref={setMap} className={styles.mapCanvas} center={[0, 0]} zoom={2} maxZoom={tiles.maxZoom}
        scrollWheelZoom={false} worldCopyJump={false}>
        <TileLayer url={tiles.url} attribution={tiles.attribution} maxZoom={tiles.maxZoom} />
        {savedArea && <Polygon positions={mapPath(savedArea).map(toLatLng)} eventHandlers={labelled('Saved geofence')}
          pathOptions={{ className: styles.savedArea, interactive: false }} />}
        {draftPath.length > 1 && (draft?.closed
          ? <Polygon key="closed" positions={draftPath.map(toLatLng)} eventHandlers={labelled('Draft geofence')}
            pathOptions={{ className: styles.draftArea, dashArray: '6 4', interactive: false }} />
          : <Polyline key="open" positions={draftPath.map(toLatLng)} eventHandlers={labelled('Draft geofence')}
            pathOptions={{ className: styles.draftArea, dashArray: '6 4', interactive: false }} />)}
        {draft?.markers.map(({ point, label: pointLabel }) => <CircleMarker key={pointLabel} center={toLatLng(point)} radius={6}
          eventHandlers={labelled(`Draft point ${pointLabel}`)} pathOptions={{ className: styles.draftPoint, interactive: false }}>
          <Tooltip permanent direction="right" offset={[8, 0]} className={styles.draftLabel}>{pointLabel}</Tooltip>
        </CircleMarker>)}
        {location && <CircleMarker key={label} center={toLatLng(location)} radius={10} eventHandlers={labelled(`${label} marker`)}
          pathOptions={{ className: fresh ? styles.currentMarker : styles.lastKnownMarker, weight: 3, interactive: false }} />}
        {onPick && <MapEvents onPick={pick} onCenter={setCenterText} />}
      </MapContainer>
      {onPick && <span className={styles.crosshair} aria-hidden="true" />}
    </div>
    {onPick && <>
      <p id={instructions} className="muted">
        Click the map to set the selected geofence point, or focus the map, move it with the arrow keys, and press Enter to set the point under the center crosshair.
      </p>
      <p className="muted" aria-live="polite">{centerText}</p>
    </>}
    <div className={styles.actions}>
      <Button variant="secondary" disabled={!location} onClick={() => {
        if (map && location) showView(map, centerTarget(location, map.getZoom()))
      }}>Center on latest location</Button>
      <Button variant="secondary" disabled={!draft}
        onClick={() => draft && fit(draft.area.length ? draft.area : draft.markers.map(({ point }) => point))}>
        Fit draft
      </Button>
      <Button variant="secondary" disabled={known.length === 0} onClick={() => fit(known)}>Fit location and geofence</Button>
      <Button variant="secondary" onClick={() => fit([])}>Show world view</Button>
    </div>
  </div>
}
