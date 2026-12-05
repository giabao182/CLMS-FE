import { useMemo } from 'react'
import { qrModules } from './qrModules'
import styles from './TwoStepCard.module.css'

const quietZone = 4

export function QrCode({ value, label }: { value: string; label: string }) {
  const { path, size } = useMemo(() => {
    const grid = qrModules(value)
    const squares = grid.dark.flatMap((dark, index) => dark
      ? [`M${(index % grid.size) + quietZone} ${Math.floor(index / grid.size) + quietZone}h1v1h-1z`]
      : [])
    return { path: squares.join(''), size: grid.size + quietZone * 2 }
  }, [value])
  return <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className={styles.qr}>
    <path d={path} />
  </svg>
}
