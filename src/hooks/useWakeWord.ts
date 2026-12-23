import { useEffect, useRef } from 'react'
import { onWakeWord, setWakeWordEnabled } from '../assistant/wakeWord'

/** Escucha «Hey Lumi» mientras `enabled` sea cierto y avisa con la versión más reciente de `onWake`. */
export function useWakeWord(enabled: boolean, onWake: () => void) {
  const latest = useRef(onWake)
  useEffect(() => { latest.current = onWake })

  useEffect(() => {
    if (!enabled) return
    const removeListener = onWakeWord(() => latest.current())
    void setWakeWordEnabled(true).catch((error) => console.warn('No se puede escuchar «Hey Lumi».', error))
    return () => {
      removeListener()
      void setWakeWordEnabled(false).catch(() => undefined)
    }
  }, [enabled])
}
