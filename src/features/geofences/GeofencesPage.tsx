import { useMemo, useRef, useState, type SubmitEvent } from 'react'
import { ArrowLeft, Info, Plus, Scan, Trash2 } from 'lucide-react'
import {
  DemoDataToolbar,
  DemoEmptyState,
  DemoErrorState,
  DemoLoadingState,
} from '../../components/DemoDataToolbar'
import { PageHeader } from '../../components/PageHeader'
import { Button, ButtonLink } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import type { Geofence, MockDataset } from '../../shared/domain/types'
import { formatCoordinates, plural } from '../../shared/format'
import { createMockDataset } from '../../shared/mocks/dataset'
import { useDemoDataState } from '../../shared/useDemoDataState'
import {
  buildPreviewGeofence,
  createBlankDraft,
  draftFromGeofence,
  PREVIEW_H,
  PREVIEW_W,
  projectZonePreview,
  validateAndBuildGeofence,
  type GeofenceFormDraft,
  type GeofenceShape,
  type GeofenceValidationErrors,
} from './geofenceModel'
import styles from './GeofencesPage.module.css'

export function GeofencesPage() {
  const [data, setData] = useState<MockDataset>(createMockDataset)
  const [isModified, setIsModified] = useState(false)
  const [editingId, setEditingId] = useState<string | null>('zone-circle')
  const [draft, setDraft] = useState<GeofenceFormDraft>(() =>
    data.geofences[0] ? draftFromGeofence(data.geofences[0]) : createBlankDraft(),
  )
  const [errors, setErrors] = useState<GeofenceValidationErrors>({})
  const [submitted, setSubmitted] = useState(false)
  const [statusNotice, setStatusNotice] = useState<string | null>(null)
  const [nextIndex, setNextIndex] = useState(1)
  const formRef = useRef<HTMLFormElement>(null)
  const { dataState, changeDataState, retry } = useDemoDataState('loaded')

  const usageByZone = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const state of data.trackingStates) {
      if (!state.activeGeofenceId) continue
      const link = data.deviceLinks.find((item) => item.id === state.deviceLinkId)
      const child = data.children.find((item) => item.id === link?.childId)
      const names = map.get(state.activeGeofenceId) ?? []
      if (child) names.push(child.displayName)
      map.set(state.activeGeofenceId, names)
    }
    return map
  }, [data])

  const livePreviewZone = useMemo(() => {
    const preview = buildPreviewGeofence(editingId ?? 'preview', draft)
    if (preview) return preview
    return data.geofences.find((zone) => zone.id === editingId) ?? data.geofences[0] ?? null
  }, [data.geofences, draft, editingId])

  const previewGeometry = useMemo(
    () => (livePreviewZone ? projectZonePreview(livePreviewZone) : null),
    [livePreviewZone],
  )

  const resetDemo = () => {
    const fresh = createMockDataset()
    setData(fresh)
    setIsModified(false)
    setEditingId(fresh.geofences[0]?.id ?? null)
    setDraft(fresh.geofences[0] ? draftFromGeofence(fresh.geofences[0]) : createBlankDraft())
    setErrors({})
    setSubmitted(false)
    setNextIndex(1)
    setStatusNotice('Restored the initial demo geofences.')
  }

  const startCreate = (shape: GeofenceShape = 'CIRCLE') => {
    setEditingId(null)
    setDraft(createBlankDraft(shape))
    setErrors({})
    setSubmitted(false)
    setStatusNotice(null)
  }

  const startEdit = (zone: Geofence) => {
    setEditingId(zone.id)
    setDraft(draftFromGeofence(zone))
    setErrors({})
    setSubmitted(false)
    setStatusNotice(null)
  }

  const removeZone = (zone: Geofence) => {
    const assigned = usageByZone.get(zone.id) ?? []
    setData((current) => ({
      ...current,
      geofences: current.geofences.filter((item) => item.id !== zone.id),
      trackingStates: current.trackingStates.map((state) =>
        state.activeGeofenceId === zone.id ? { ...state, activeGeofenceId: null } : state,
      ),
    }))
    setIsModified(true)
    if (editingId === zone.id) {
      startCreate('CIRCLE')
    }
    setStatusNotice(
      assigned.length > 0
        ? `Removed "${zone.name}" from local demo state (unassigned from ${assigned.join(', ')} on this page only).`
        : `Removed "${zone.name}" from local demo state.`,
    )
  }

  const updateDraft = (updater: (current: GeofenceFormDraft) => GeofenceFormDraft) => {
    setDraft((current) => {
      const next = updater(current)
      if (submitted) {
        setErrors(validateAndBuildGeofence(editingId ?? 'preview', next).errors)
      }
      return next
    })
  }

  const focusFirstError = (validationErrors: GeofenceValidationErrors) => {
    const firstField = validationErrors.name
      ? 'geofenceName'
      : validationErrors.centerLat
        ? 'centerLat'
        : validationErrors.centerLon
          ? 'centerLon'
          : validationErrors.radiusMeters
            ? 'radiusMeters'
            : validationErrors.vertices
              ? (() => {
                  for (let i = 0; i < validationErrors.vertices.length; i++) {
                    if (validationErrors.vertices[i]?.latitude) return `v${i + 1}-lat`
                    if (validationErrors.vertices[i]?.longitude) return `v${i + 1}-lon`
                  }
                  return undefined
                })()
              : undefined
    if (!firstField) return
    const element = formRef.current?.elements.namedItem(firstField)
    if (element instanceof HTMLInputElement) element.focus()
  }

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitted(true)
    const targetId = editingId ?? `zone-demo-${nextIndex}`
    const { geofence, errors: validationErrors } = validateAndBuildGeofence(targetId, draft)
    setErrors(validationErrors)
    if (!geofence) {
      focusFirstError(validationErrors)
      return
    }
    setSubmitted(false)

    if (editingId) {
      setData((current) => ({
        ...current,
        geofences: current.geofences.map((zone) => (zone.id === editingId ? geofence : zone)),
      }))
      setStatusNotice(
        `Updated "${geofence.name}" in local demo state. No backend save or location re-evaluation occurred.`,
      )
    } else {
      setData((current) => ({
        ...current,
        geofences: [...current.geofences, geofence],
      }))
      setEditingId(geofence.id)
      setNextIndex((value) => value + 1)
      setStatusNotice(
        `Added "${geofence.name}" to local demo state. No backend save or authorization check occurred.`,
      )
    }
    setIsModified(true)
  }

  const updateVertex = (index: 0 | 1 | 2 | 3, field: 'latitude' | 'longitude', value: string) => {
    updateDraft((current) => {
      const nextVertices: GeofenceFormDraft['vertices'] = [
        { ...current.vertices[0] },
        { ...current.vertices[1] },
        { ...current.vertices[2] },
        { ...current.vertices[3] },
      ]
      nextVertices[index][field] = value
      return { ...current, vertices: nextVertices }
    })
  }

  return (
    <>
      <PageHeader
        code="S06"
        title="Geofences"
        description="Configure permitted circular and four-point areas used for monitoring."
        action={
          <ButtonLink to="/tracking" variant="secondary">
            <ArrowLeft size={18} aria-hidden="true" />
            Back to tracking
          </ButtonLink>
        }
      />

      <DemoDataToolbar
        asOf={data.asOf}
        radioName="geofences-data-state"
        dataState={dataState}
        emptyLabel="No geofences"
        extraNote="Changes update local page state only and are not saved to a backend."
        isModified={isModified}
        onReset={resetDemo}
        onChangeDataState={changeDataState}
      />

      <section aria-busy={dataState === 'loading'}>
        {dataState === 'loading' && <DemoLoadingState label="Loading configured geofences…" />}

        {dataState === 'error' && (
          <DemoErrorState
            title="Couldn’t load geofences"
            description="Permitted areas could not be loaded. Monitoring rules are not changed locally."
            onRetry={retry}
          />
        )}

        {dataState === 'empty' && (
          <DemoEmptyState
            icon={Scan}
            title="No geofences configured"
            description="Supported shapes include circles defined by a center and radius, and closed areas defined by four perimeter vertices."
            action={
              <ButtonLink to="/tracking" variant="secondary">
                <ArrowLeft size={16} aria-hidden="true" />
                Back to tracking
              </ButtonLink>
            }
          />
        )}

        {dataState === 'loaded' && (
          <div className={styles.layout}>
            <div className={styles.column}>
              <Card>
                <div className={styles.sectionHeader}>
                  <h2>Configured zones ({data.geofences.length})</h2>
                  <Button
                    variant="secondary"
                    className={styles.compactButton}
                    onClick={() => startCreate(draft.shape)}
                  >
                    <Plus size={16} aria-hidden="true" />
                    New demo zone
                  </Button>
                </div>

                {data.geofences.length === 0 ? (
                  <p className="muted">
                    All local demo zones have been removed. Use the form to add a zone or click
                    Reset mock data above.
                  </p>
                ) : (
                  <ul className={styles.zoneList}>
                    {data.geofences.map((zone) => {
                      const assigned = usageByZone.get(zone.id) ?? []
                      const isEditing = editingId === zone.id
                      return (
                        <li
                          key={zone.id}
                          className={`${styles.zoneCard} ${isEditing ? styles.zoneCardActive : ''}`}
                        >
                          <div className={styles.zoneTop}>
                            <div>
                              <h3>{zone.name}</h3>
                              <p className="muted">
                                {assigned.length > 0
                                  ? `Assigned to ${assigned.join(', ')}`
                                  : 'Not assigned to any demo link'}
                              </p>
                            </div>
                            <span className="pill">
                              {zone.shape === 'CIRCLE' ? 'Circle' : 'Four-point polygon'}
                            </span>
                          </div>

                          <dl className={styles.zoneMeta}>
                            {zone.shape === 'CIRCLE' ? (
                              <>
                                <div>
                                  <dt>Center</dt>
                                  <dd className={styles.mono}>{formatCoordinates(zone.center)}</dd>
                                </div>
                                <div>
                                  <dt>Radius</dt>
                                  <dd>{plural(zone.radiusMeters, 'meter')}</dd>
                                </div>
                              </>
                            ) : (
                              <div>
                                <dt>Vertices</dt>
                                <dd>
                                  <ol className={styles.vertexList}>
                                    {zone.vertices.map((vertex, idx) => (
                                      <li key={idx}>
                                        V{idx + 1}: {formatCoordinates(vertex)}
                                      </li>
                                    ))}
                                  </ol>
                                </dd>
                              </div>
                            )}
                          </dl>

                          <div className={styles.zoneActions}>
                            <Button
                              variant="secondary"
                              className={styles.compactButton}
                              onClick={() => startEdit(zone)}
                            >
                              {isEditing ? 'Editing now' : 'Inspect / Edit'}
                            </Button>
                            <Button
                              variant="secondary"
                              className={styles.compactButton}
                              onClick={() => removeZone(zone)}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              Remove (demo)
                            </Button>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </Card>

              {previewGeometry && livePreviewZone && (
                <Card>
                  <div className={styles.sectionHeader}>
                    <h2>Schematic shape preview</h2>
                    <span className="pill">
                      {livePreviewZone.shape === 'CIRCLE' ? 'Circle' : '4 vertices'}
                    </span>
                  </div>
                  <svg
                    viewBox={`0 0 ${PREVIEW_W} ${PREVIEW_H}`}
                    className={styles.previewSvg}
                    role="img"
                    aria-label={`Schematic geometry preview for ${livePreviewZone.name}`}
                  >
                    <defs>
                      <pattern id="geo-grid" width="30" height="30" patternUnits="userSpaceOnUse">
                        <path d="M 30 0 L 0 0 0 30" fill="none" stroke="#e2e8f0" strokeWidth="1" />
                      </pattern>
                    </defs>
                    <rect width={PREVIEW_W} height={PREVIEW_H} fill="url(#geo-grid)" />

                    {previewGeometry.kind === 'CIRCLE' ? (
                      <g>
                        <circle
                          cx={previewGeometry.cx}
                          cy={previewGeometry.cy}
                          r={previewGeometry.r}
                          fill="rgba(37, 99, 235, 0.14)"
                          stroke="#2563eb"
                          strokeWidth="2.5"
                          strokeDasharray="6 4"
                        />
                        <line
                          x1={previewGeometry.cx}
                          y1={previewGeometry.cy}
                          x2={previewGeometry.cx + previewGeometry.r}
                          y2={previewGeometry.cy}
                          stroke="#1d4ed8"
                          strokeWidth="2"
                        />
                        <circle cx={previewGeometry.cx} cy={previewGeometry.cy} r={4} fill="#1d4ed8" />
                        <text
                          x={previewGeometry.cx + previewGeometry.r / 2}
                          y={previewGeometry.cy - 8}
                          textAnchor="middle"
                          fontSize="12"
                          fontWeight="600"
                          fill="#1e40af"
                        >
                          {livePreviewZone.shape === 'CIRCLE'
                            ? `${livePreviewZone.radiusMeters} m`
                            : ''}
                        </text>
                      </g>
                    ) : (
                      <g>
                        <polygon
                          points={previewGeometry.points
                            .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
                            .join(' ')}
                          fill="rgba(37, 99, 235, 0.14)"
                          stroke="#2563eb"
                          strokeWidth="2.5"
                          strokeDasharray="6 4"
                        />
                        {previewGeometry.points.map((point) => (
                          <g key={point.label}>
                            <circle cx={point.x} cy={point.y} r={5} fill="#1d4ed8" />
                            <text
                              x={point.x + 8}
                              y={point.y - 6}
                              fontSize="12"
                              fontWeight="700"
                              fill="#1e40af"
                            >
                              {point.label}
                            </text>
                          </g>
                        ))}
                      </g>
                    )}
                  </svg>
                  <p className={styles.previewCaption}>
                    Schematic preview only (not a real map). Four-point areas close from V4 back to
                    V1 automatically.
                  </p>
                </Card>
              )}
            </div>

            <Card>
              <div className={styles.sectionHeader}>
                <h2>{editingId ? 'Edit geofence (demo)' : 'Create geofence (demo)'}</h2>
              </div>

              {statusNotice && (
                <p className={styles.statusNotice} role="status">
                  <Info size={16} aria-hidden="true" />
                  <span>{statusNotice}</span>
                </p>
              )}

              <form ref={formRef} noValidate className={styles.form} onSubmit={handleSubmit}>
                <Input
                  label="Geofence name"
                  name="geofenceName"
                  placeholder="e.g. School perimeter"
                  value={draft.name}
                  error={errors.name}
                  onChange={(event) =>
                    updateDraft((current) => ({ ...current, name: event.target.value }))
                  }
                />

                <fieldset className={styles.shapeFieldset}>
                  <legend>Shape type</legend>
                  <div className={styles.shapeOptions}>
                    <label className={styles.radioLabel}>
                      <input
                        type="radio"
                        name="geofence-shape"
                        value="CIRCLE"
                        checked={draft.shape === 'CIRCLE'}
                        onChange={() => {
                          setErrors({})
                          setSubmitted(false)
                          setDraft((current) => ({ ...current, shape: 'CIRCLE' }))
                        }}
                      />
                      Circle (center + radius)
                    </label>
                    <label className={styles.radioLabel}>
                      <input
                        type="radio"
                        name="geofence-shape"
                        value="QUADRILATERAL"
                        checked={draft.shape === 'QUADRILATERAL'}
                        onChange={() => {
                          setErrors({})
                          setSubmitted(false)
                          setDraft((current) => ({ ...current, shape: 'QUADRILATERAL' }))
                        }}
                      />
                      Closed area (4 vertices)
                    </label>
                  </div>
                </fieldset>

                {draft.shape === 'CIRCLE' ? (
                  <>
                    <div className={styles.twoCols}>
                      <Input
                        label="Center latitude"
                        name="centerLat"
                        inputMode="decimal"
                        value={draft.centerLat}
                        error={errors.centerLat}
                        onChange={(event) =>
                          updateDraft((current) => ({ ...current, centerLat: event.target.value }))
                        }
                      />
                      <Input
                        label="Center longitude"
                        name="centerLon"
                        inputMode="decimal"
                        value={draft.centerLon}
                        error={errors.centerLon}
                        onChange={(event) =>
                          updateDraft((current) => ({ ...current, centerLon: event.target.value }))
                        }
                      />
                    </div>
                    <Input
                      label="Radius (meters)"
                      name="radiusMeters"
                      inputMode="decimal"
                      hint="Backend minimum/maximum radius policies have not been decided."
                      value={draft.radiusMeters}
                      error={errors.radiusMeters}
                      onChange={(event) =>
                        updateDraft((current) => ({ ...current, radiusMeters: event.target.value }))
                      }
                    />
                  </>
                ) : (
                  <>
                    <p className={styles.policyNote}>
                      Enter four vertices in perimeter order. The last edge connects V4 back to V1.
                    </p>
                    {([0, 1, 2, 3] as const).map((idx) => (
                      <div key={idx} className={styles.vertexGroup}>
                        <h3>Vertex {idx + 1}</h3>
                        <div className={styles.twoCols}>
                          <Input
                            label={`Vertex ${idx + 1} latitude`}
                            name={`v${idx + 1}-lat`}
                            inputMode="decimal"
                            value={draft.vertices[idx].latitude}
                            error={errors.vertices?.[idx]?.latitude}
                            onChange={(event) => updateVertex(idx, 'latitude', event.target.value)}
                          />
                          <Input
                            label={`Vertex ${idx + 1} longitude`}
                            name={`v${idx + 1}-lon`}
                            inputMode="decimal"
                            value={draft.vertices[idx].longitude}
                            error={errors.vertices?.[idx]?.longitude}
                            onChange={(event) => updateVertex(idx, 'longitude', event.target.value)}
                          />
                        </div>
                      </div>
                    ))}
                  </>
                )}

                {errors.geometry && (
                  <p className={styles.geometryError} role="alert">
                    {errors.geometry}
                  </p>
                )}

                <p className={styles.policyNote}>
                  Frontend geometry check only. Coordinate accuracy, persistence rules, and
                  authorization belong to the backend.
                </p>

                <div className={styles.formActions}>
                  <Button type="submit">
                    {editingId ? 'Save zone changes (demo)' : 'Add demo zone'}
                  </Button>
                  {editingId && (
                    <Button variant="secondary" onClick={() => startCreate(draft.shape)}>
                      Switch to new zone
                    </Button>
                  )}
                </div>
              </form>
            </Card>
          </div>
        )}
      </section>
    </>
  )
}
