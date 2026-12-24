import { useCallback, useEffect, useState } from 'react'
import { checkSystemPermissions, requestSystemPermission, SYSTEM_PERMISSIONS, type SystemPermission, type SystemPermissionStatus } from '../systemPermissions'

/** `status` es null en el navegador y undefined mientras se consulta. */
export function useSystemPermissions() {
  const [status, setStatus] = useState<SystemPermissionStatus | null | undefined>()
  const [error, setError] = useState<'check' | 'request' | null>(null)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    try {
      setStatus(await checkSystemPermissions())
      setError((current) => current === 'check' ? null : current)
    } catch (reason) {
      console.warn('No se han podido comprobar los permisos.', reason)
      setError('check')
    }
  }, [])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- el estado procede de permisos nativos asíncronos
    void refresh()
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])

  const missing: SystemPermission[] = status ? SYSTEM_PERMISSIONS.filter((permission) => !status[permission]) : []

  const request = async (permissions: SystemPermission[], openSettings: boolean) => {
    setBusy(true)
    setError(null)
    // Uno a uno: Android solo atiende una petición a la vez, y rechazar una no impide pedir las demás.
    for (const permission of permissions) {
      try {
        await requestSystemPermission(permission, openSettings)
      } catch (reason) {
        console.warn('No se ha podido pedir un permiso.', permission, reason)
        setError('request')
      }
      await refresh()
    }
    setBusy(false)
  }

  return {
    status,
    error,
    busy,
    missing,
    refresh,
    requestOne: (permission: SystemPermission) => request([permission], true),
    requestAll: () => request(missing, false),
  }
}
