import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { flushSync } from 'react-dom'
import { DASHBOARD_STORAGE_KEY, readAppStorageRecord, usesNativeAppStorage, writeAppStorage } from '../appStorage'
import { mergeDashboardState, sameData } from '../dashboardMerge'
import { loadDashboardState, saveDashboardState, type DashboardState } from '../dashboardState'

interface DashboardPersistenceOptions {
  state: DashboardState
  stateRef: { current: DashboardState }
  setState: Dispatch<SetStateAction<DashboardState>>
}

export function useDashboardPersistence({ state, stateRef, setState }: DashboardPersistenceOptions) {
  const [ready, setReady] = useState(!usesNativeAppStorage())
  const persistenceReady = useRef(!usesNativeAppStorage())
  // Last state known to be in native storage, with its revision. Phones write to the same record.
  const syncedState = useRef<DashboardState | null>(null)
  const syncedRevision = useRef<number | null>(null)
  const unsaved = useRef(false)
  const synchronize = useRef<() => void>(() => {})

  useEffect(() => {
    if (!usesNativeAppStorage()) return
    let cancelled = false
    let busy = false

    const start = async () => {
      const stored = await readAppStorageRecord(DASHBOARD_STORAGE_KEY)
      if (cancelled) return
      let nextState = stored.value ? loadDashboardState(stored.value) : stateRef.current
      let revision = stored.updatedAt
      if (!stored.value) {
        const result = await writeAppStorage(DASHBOARD_STORAGE_KEY, JSON.stringify(nextState), { expectedUpdatedAt: stored.updatedAt })
        if (cancelled) return
        if (result.conflict && result.value) nextState = loadDashboardState(result.value)
        revision = result.updatedAt
      }
      syncedState.current = nextState
      syncedRevision.current = revision
      persistenceReady.current = true
      stateRef.current = nextState
      setState(nextState)
      setReady(true)
    }

    const applyRemote = (value: string, revision: number | null) => {
      const base = syncedState.current ?? stateRef.current
      const remote = loadDashboardState(value)
      // Flushed synchronously so no edit can be saved with the new revision before being merged.
      flushSync(() => setState((current) => mergeDashboardState(base, current, remote)))
      syncedState.current = remote
      syncedRevision.current = revision
      unsaved.current = !sameData(stateRef.current, remote)
    }

    const save = async () => {
      const snapshot = stateRef.current
      unsaved.current = false
      try {
        const result = await writeAppStorage(DASHBOARD_STORAGE_KEY, JSON.stringify(snapshot), { expectedUpdatedAt: syncedRevision.current })
        if (!result.conflict) {
          syncedState.current = snapshot
          syncedRevision.current = result.updatedAt
        } else if (!cancelled) {
          if (result.value) applyRemote(result.value, result.updatedAt)
          else {
            syncedRevision.current = result.updatedAt
            unsaved.current = true
          }
        }
      } catch (error) {
        unsaved.current = true
        throw error
      }
    }

    const run = async (poll: boolean) => {
      if (busy) return
      busy = true
      try {
        if (!persistenceReady.current) await start()
        else if (poll && !unsaved.current) {
          const stored = await readAppStorageRecord(DASHBOARD_STORAGE_KEY, syncedRevision.current)
          if (!cancelled && stored.value && stored.updatedAt !== null && stored.updatedAt !== syncedRevision.current) applyRemote(stored.value, stored.updatedAt)
        }
        while (persistenceReady.current && unsaved.current) await save()
      } catch (error) {
        console.warn('No se pudo recuperar o sincronizar el almacenamiento privado de LumiHome.', error)
      } finally {
        busy = false
      }
    }

    synchronize.current = () => void run(false)
    void run(true)
    // Also retries a failed save.
    const interval = window.setInterval(() => void run(true), 1_000)
    return () => { cancelled = true; window.clearInterval(interval) }
  }, [setState, stateRef])

  useLayoutEffect(() => {
    stateRef.current = state
    if (!persistenceReady.current) return
    if (!usesNativeAppStorage()) {
      saveDashboardState(state)
      return
    }
    if (state === syncedState.current) return
    unsaved.current = true
    synchronize.current()
  }, [state, stateRef])

  return ready
}
