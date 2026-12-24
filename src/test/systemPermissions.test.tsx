import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PermissionList } from '../components/settings/PermissionList'
import { useSystemPermissions } from '../hooks/useSystemPermissions'

const android = vi.hoisted(() => ({
  notifications: 'prompt',
  microphone: 'prompt',
  answer: 'granted',
  screens: { exactAlarm: false, writeSettings: false, installUpdates: false } as Record<string, boolean>,
  asked: [] as string[],
}))

vi.mock('@capacitor/core', async (original) => {
  const { Capacitor, ...core } = await original<typeof import('@capacitor/core')>()
  return { ...core, Capacitor: { ...Capacitor, isNativePlatform: () => true }, registerPlugin: () => ({
    check: async () => ({ ...android.screens }),
    open: async ({ permission }: { permission: string }) => {
      android.asked.push(permission)
      if (permission in android.screens) android.screens[permission] = true
      return { ...android.screens }
    },
  }) }
})
vi.mock('../assistant/wakeWord', () => ({
  checkMicrophonePermission: async () => android.microphone,
  requestMicrophonePermission: async () => { android.asked.push('microphone'); return android.microphone = android.answer },
}))
vi.mock('../notificationPermissions', () => ({
  NOTIFICATION_SETTINGS_CHANGED_EVENT: 'cambio',
  checkNotificationPermissionStatus: async () => ({ display: android.notifications }),
  requestNotificationDisplayPermission: async () => { android.asked.push('notifications'); return android.notifications = android.answer },
}))

function Permissions() { return <PermissionList {...useSystemPermissions()} /> }

describe('permisos de la bienvenida', () => {
  beforeEach(() => {
    Object.assign(android, { notifications: 'prompt', microphone: 'prompt', answer: 'granted', screens: { exactAlarm: false, writeSettings: false, installUpdates: false }, asked: [] })
  })

  it('«Permitir todo» los pide uno a uno', async () => {
    render(<Permissions />)
    fireEvent.click(await screen.findByRole('button', { name: 'Permitir todo' }))
    await waitFor(() => expect(screen.getAllByText('Permitido')).toHaveLength(5))
    expect(android.asked).toEqual(['notifications', 'microphone', 'exactAlarm', 'writeSettings', 'installUpdates'])
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('rechazar un permiso no impide pedir los demás y después lleva a los ajustes de Android', async () => {
    android.answer = 'denied'
    render(<Permissions />)
    fireEvent.click(await screen.findByRole('button', { name: 'Permitir todo' }))
    await waitFor(() => expect(screen.getAllByText('Permitido')).toHaveLength(3))
    expect(android.asked).not.toContain('application')

    fireEvent.click(within(screen.getByText('Micrófono').closest('li')!).getByRole('button'))
    await waitFor(() => expect(android.asked.at(-1)).toBe('application'))
  })
})
