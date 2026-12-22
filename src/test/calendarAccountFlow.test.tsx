import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { loadDashboardState } from '../dashboardState'
import type { CalendarAccount, CalendarSyncResult } from '../calendarSync/contracts'

const relay = vi.hoisted(() => ({ beginConnection: vi.fn(), getConnection: vi.fn(), synchronize: vi.fn(), disconnect: vi.fn() }))
vi.mock('../calendarSync/relayClient', () => ({ calendarRelay: relay }))
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,test') } }))

describe('conexión y desconexión de calendarios', () => {
  afterEach(() => vi.useRealTimers())

  it.each(['google', 'outlook'] as const)('evita sincronizaciones simultáneas y descarta respuestas después de desconectar %s', async provider => {
    vi.useFakeTimers()
    const name = provider === 'google' ? 'Google' : 'Outlook'
    const account: CalendarAccount = { id: `${provider}-qa`, provider, email: `${provider}@example.invalid`, displayName: 'Prueba', enabled: true, status: 'connected', lastSyncedAt: null, error: null }
    relay.beginConnection.mockResolvedValue({ id: 'pair', provider, authorizationUrl: 'https://example.invalid', pollToken: 'test', expiresAt: new Date(Date.now() + 300_000).toISOString() })
    relay.getConnection.mockResolvedValue({ state: 'connected', account, connectionToken: 'test' })
    let finish!: (result: CalendarSyncResult) => void
    relay.synchronize.mockReturnValue(new Promise(resolve => { finish = resolve }))
    relay.disconnect.mockResolvedValue(undefined)
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Ir a Calendario' }))
    const providerCard = screen.getByText(name, { exact: true }).closest('article')!
    fireEvent.click(within(providerCard).getByRole('button', { name: 'Conectar' }))
    await act(async () => {})
    await act(async () => { await vi.advanceTimersByTimeAsync(2500) })
    expect(relay.synchronize).toHaveBeenCalledTimes(1)
    await act(async () => { await vi.advanceTimersByTimeAsync(1500) })
    expect(relay.synchronize).toHaveBeenCalledTimes(1)
    expect(relay.synchronize.mock.calls[0][2]).toEqual([])

    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cerrar' }))
    fireEvent.click(screen.getByRole('button', { name: `Desconectar ${name}` }))
    await act(async () => {})
    expect(loadDashboardState().calendarAccounts).toHaveLength(0)
    await act(async () => { finish({ calendars: [], events: [], acknowledgedOutboxIds: [], createdEvents: [], failedOutbox: [], syncedAt: new Date().toISOString() }) })
    expect(loadDashboardState().calendarAccounts).toHaveLength(0)
  })
})
