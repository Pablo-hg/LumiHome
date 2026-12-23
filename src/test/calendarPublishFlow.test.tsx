import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import type { CalendarOutboxEntry, CalendarProviderId } from '../calendarSync/contracts'
import { DEFAULT_DASHBOARD_STATE, loadDashboardState, saveDashboardState } from '../dashboardState'

const relay = vi.hoisted(() => ({ beginConnection: vi.fn(), getConnection: vi.fn(), synchronize: vi.fn(), disconnect: vi.fn() }))
vi.mock('../calendarSync/relayClient', () => ({ calendarRelay: relay }))
vi.mock('../calendarSync/secretVault', () => ({ readCalendarConnectionToken: vi.fn().mockResolvedValue('test'), writeCalendarConnectionToken: vi.fn(), removeCalendarConnectionToken: vi.fn() }))

const account = (provider: CalendarProviderId) => ({ id: `${provider}-a`, provider, email: 'qa@example.invalid', displayName: 'Prueba', status: 'connected' as const, enabled: true, lastSyncedAt: null, error: null })
const advance = (milliseconds: number) => act(async () => { await vi.advanceTimersByTimeAsync(milliseconds) })
const sentTo = (provider: CalendarProviderId) => relay.synchronize.mock.calls.filter(([target]) => target.provider === provider).flatMap(([, , outbox]) => outbox as CalendarOutboxEntry[])

const publish = (target: { provider: CalendarProviderId; id: string }, _token: string, outbox: CalendarOutboxEntry[]) => Promise.resolve({
  calendars: [], events: [], failedOutbox: [], syncedAt: new Date().toISOString(),
  acknowledgedOutboxIds: outbox.map((entry) => entry.id),
  createdEvents: outbox.map((entry) => ({ eventId: entry.eventId, event: { ...entry.event!, provider: target.provider, accountId: target.id, calendarId: 'main', externalId: `${target.provider}-1`, externalVersion: '1', deleted: false } })),
})

async function openEditor(providers: CalendarProviderId[]) {
  saveDashboardState({ ...structuredClone(DEFAULT_DASHBOARD_STATE), calendarAccounts: providers.map(account) })
  render(<App />)
  await advance(2000)
  relay.synchronize.mockClear()
  fireEvent.click(screen.getByRole('button', { name: 'Ir a Calendario' }))
  fireEvent.click(screen.getByRole('button', { name: 'Nuevo' }))
  const editor = within(screen.getByRole('dialog', { name: 'Editar evento' }))
  fireEvent.change(editor.getByLabelText('Título'), { target: { value: 'Dentista' } })
  return editor
}

describe('casillas de Google y Outlook al crear un evento', () => {
  beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); relay.synchronize.mockReset().mockImplementation(publish) })
  afterEach(() => vi.useRealTimers())

  it('sin marcar nada guarda el evento en la tablet y no envía nada', async () => {
    const editor = await openEditor(['google', 'outlook'])
    expect(editor.getAllByRole('checkbox').map((box) => box.getAttribute('aria-checked'))).toEqual(['false', 'false'])
    expect(editor.getAllByText(/Se guarda solo en esta tablet/)).toHaveLength(1)
    fireEvent.click(editor.getByRole('button', { name: 'Guardar' }))
    await advance(3000)
    expect(relay.synchronize).not.toHaveBeenCalled()
    expect(loadDashboardState().calendarEvents).toMatchObject([{ title: 'Dentista', source: 'local' }])
  })

  it('con las dos marcadas lo envía una vez a cada cuenta', async () => {
    const editor = await openEditor(['google', 'outlook'])
    editor.getAllByRole('checkbox').forEach((box) => fireEvent.click(box))
    fireEvent.click(editor.getByRole('button', { name: 'Guardar' }))
    await advance(5000)
    expect(sentTo('google').map((entry) => entry.event?.title)).toEqual(['Dentista'])
    expect(sentTo('outlook').map((entry) => entry.event?.title)).toEqual(['Dentista'])
    expect(loadDashboardState().calendarEvents.map((event) => event.source).sort()).toEqual(['google', 'outlook'])
  })

  it('si el envío falla conserva el evento y no reintenta en bucle', async () => {
    const editor = await openEditor(['google'])
    relay.synchronize.mockRejectedValue(new Error('Servicio no disponible'))
    fireEvent.click(editor.getByRole('checkbox', { name: 'Google' }))
    fireEvent.click(editor.getByRole('button', { name: 'Guardar' }))
    await advance(20_000)
    expect(relay.synchronize).toHaveBeenCalledTimes(1)
    expect(loadDashboardState().calendarEvents).toMatchObject([{ title: 'Dentista', source: 'local', sendTo: ['google'] }])
  })

  it('oculta las casillas en las tareas', async () => {
    const editor = await openEditor(['google'])
    fireEvent.click(editor.getByRole('button', { name: /Tarea/ }))
    expect(editor.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(editor.getByText(/Se guarda solo en esta tablet/)).toBeInTheDocument()
  })
})
