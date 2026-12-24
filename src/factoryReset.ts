import { Capacitor, registerPlugin } from '@capacitor/core'
import type { CalendarAccount } from './calendarSync/contracts'
import { calendarRelay } from './calendarSync/relayClient'
import { readCalendarConnectionToken } from './calendarSync/secretVault'

interface FactoryResetPlugin {
  reset(): Promise<void>
}

const NativeFactoryReset = registerPlugin<FactoryResetPlugin>('FactoryReset')
const DISCONNECT_TIMEOUT_MS = 10_000

/**
 * Retira del servicio de calendarios el acceso de cada cuenta y devuelve las que no se han
 * podido desconectar. Los eventos de Google y Outlook no se tocan.
 */
export async function disconnectAccountsForReset(accounts: CalendarAccount[]): Promise<CalendarAccount[]> {
  const pending = await Promise.all(accounts.map(async (account) => {
    let timeout: number | undefined
    try {
      const token = await readCalendarConnectionToken(account.id)
      if (!token) return []
      await Promise.race([
        calendarRelay.disconnect(account, token),
        new Promise((_, reject) => { timeout = window.setTimeout(() => reject(new Error('timeout')), DISCONNECT_TIMEOUT_MS) }),
      ])
      return []
    } catch (error) {
      console.warn('No se pudo desconectar una cuenta antes de borrar los datos.', error)
      return [account]
    } finally {
      window.clearTimeout(timeout)
    }
  }))
  return pending.flat()
}

export function clearBrowserData(storage: Storage) {
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index))
  for (const key of keys) if (key?.startsWith('pablo-tablet.')) storage.removeItem(key)
}

/**
 * En Android borra la propia aplicación por completo, como «Borrar datos» en los ajustes del
 * sistema: base de datos, fotos copiadas, móviles vinculados, credenciales, alarmas y permisos.
 * El sistema cierra la aplicación al terminar. En el navegador se recarga la página.
 */
export async function eraseEverything() {
  if (Capacitor.isNativePlatform()) {
    await NativeFactoryReset.reset()
    return
  }
  clearBrowserData(window.localStorage)
  window.history.replaceState(null, '', window.location.pathname)
  window.location.reload()
}
