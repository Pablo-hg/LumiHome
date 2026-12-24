import { Capacitor, registerPlugin } from '@capacitor/core'
import { checkMicrophonePermission, requestMicrophonePermission } from './assistant/wakeWord'
import { checkNotificationPermissionStatus, NOTIFICATION_SETTINGS_CHANGED_EVENT, requestNotificationDisplayPermission } from './notificationPermissions'

/** En el orden en que se piden: primero los que Android resuelve con un aviso, sin salir de la aplicación. */
export const SYSTEM_PERMISSIONS = ['notifications', 'microphone', 'exactAlarm', 'writeSettings', 'installUpdates'] as const
export type SystemPermission = typeof SYSTEM_PERMISSIONS[number]
export type SystemPermissionStatus = Record<SystemPermission, boolean>

type SettingsScreen = 'exactAlarm' | 'writeSettings' | 'installUpdates'

interface SystemPermissionsPlugin {
  check(): Promise<Record<SettingsScreen, boolean>>
  open(options: { permission: SettingsScreen | 'application' }): Promise<Record<SettingsScreen, boolean>>
}

const Native = registerPlugin<SystemPermissionsPlugin>('SystemPermissions')

/** Devuelve null en el navegador, donde no hay permisos de Android que pedir. */
export async function checkSystemPermissions(): Promise<SystemPermissionStatus | null> {
  if (!Capacitor.isNativePlatform()) return null
  const [notifications, microphone, screens] = await Promise.all([checkNotificationPermissionStatus(), checkMicrophonePermission(), Native.check()])
  return { notifications: notifications.display === 'granted', microphone: microphone === 'granted', ...screens }
}

/**
 * Pide un permiso. Android deja de mostrar el aviso cuando se ha rechazado antes; en ese caso,
 * con `openSettings`, abre los ajustes de la aplicación para poder concederlo allí.
 */
export async function requestSystemPermission(permission: SystemPermission, openSettings: boolean) {
  if (permission === 'notifications' || permission === 'microphone') {
    const isNotification = permission === 'notifications'
    const before = isNotification ? (await checkNotificationPermissionStatus()).display : await checkMicrophonePermission()
    if (before === 'granted') return
    if (before !== 'denied') await (isNotification ? requestNotificationDisplayPermission() : requestMicrophonePermission())
    else if (openSettings) await Native.open({ permission: 'application' })
  } else {
    await Native.open({ permission })
  }
  window.dispatchEvent(new Event(NOTIFICATION_SETTINGS_CHANGED_EVENT))
}
