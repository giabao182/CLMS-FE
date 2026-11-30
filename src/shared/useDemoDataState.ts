import { useCallback, useEffect, useRef, useState } from 'react'

export type DataState = 'loaded' | 'loading' | 'error' | 'empty'

// Demo-only delay for simulated retry button; no backend request is sent.
const SIMULATED_RETRY_MS = 850

/** Manages demo loading / load-error / empty / loaded preview states with timer cleanup. */
export function useDemoDataState(initial: DataState = 'loaded') {
  const [dataState, setDataState] = useState<DataState>(initial)
  const timerRef = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timerRef.current), [])

  const changeDataState = useCallback((next: DataState) => {
    window.clearTimeout(timerRef.current)
    setDataState(next)
  }, [])

  const retry = useCallback(() => {
    window.clearTimeout(timerRef.current)
    setDataState('loading')
    timerRef.current = window.setTimeout(() => setDataState('loaded'), SIMULATED_RETRY_MS)
  }, [])

  return { dataState, changeDataState, retry }
}
