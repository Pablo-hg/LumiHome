import { Capacitor, registerPlugin } from '@capacitor/core'

export interface AppStorageWriteResult {
  updatedAt: number | null
  /** True when the record changed after `expectedUpdatedAt`: nothing was written and `value` holds the newer data. */
  conflict?: boolean
  value?: string | null
}

interface AppStoragePlugin {
  get(options: { key: string; knownUpdatedAt?: number }): Promise<{ value: string | null; updatedAt: number | null }>
  set(options: { key: string; value: string; expectedUpdatedAt?: number | null }): Promise<AppStorageWriteResult>
  remove(options: { key: string }): Promise<void>
}

const NativeAppStorage = registerPlugin<AppStoragePlugin>('AppStorage')

export const DASHBOARD_STORAGE_KEY = 'dashboard-state'
export const WEATHER_STORAGE_KEY = 'pablo-tablet.weather-cache.v1'

export function usesNativeAppStorage() {
  return Capacitor.isNativePlatform()
}

export async function readAppStorage(key: string) {
  return (await readAppStorageRecord(key)).value
}

/** Con `knownUpdatedAt`, si el registro no ha cambiado desde esa revisión llega sin `value` y no cruza el puente con Android. */
export async function readAppStorageRecord(key: string, knownUpdatedAt: number | null = null): Promise<{ value: string | null; updatedAt: number | null }> {
  if (!usesNativeAppStorage()) return { value: window.localStorage.getItem(key), updatedAt: null }
  return NativeAppStorage.get(knownUpdatedAt === null ? { key } : { key, knownUpdatedAt })
}

export async function writeAppStorage(key: string, value: string, options: { expectedUpdatedAt?: number | null } = {}): Promise<AppStorageWriteResult> {
  if (!usesNativeAppStorage()) {
    window.localStorage.setItem(key, value)
    return { updatedAt: Date.now() }
  }
  return NativeAppStorage.set({ key, value, ...options })
}

export async function removeAppStorage(key: string) {
  if (!usesNativeAppStorage()) {
    window.localStorage.removeItem(key)
    return
  }
  await NativeAppStorage.remove({ key })
}
