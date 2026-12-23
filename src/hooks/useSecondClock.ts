import { useEffect, useReducer } from 'react'

/**
 * Hora actual con refresco cada segundo solo para el componente que la usa.
 * La aplicación se refresca por minutos: repintarla entera cada segundo saturaba la tablet.
 */
export function useSecondClock(enabled = true) {
  const [, tick] = useReducer((count: number) => count + 1, 0)
  useEffect(() => {
    if (!enabled) return
    const interval = window.setInterval(tick, 1_000)
    return () => window.clearInterval(interval)
  }, [enabled])
  return new Date()
}
