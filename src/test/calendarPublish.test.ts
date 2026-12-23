import { describe, expect, it } from 'vitest'
import { joinCalendarCopies } from '../calendarCopies'
import type { CalendarAccount, CalendarSyncResult, RemoteCalendarEvent } from '../calendarSync/contracts'
import { pendingPublications, publicationKey, settlePublications, withPublishTargets } from '../calendarSync/publish'
import { applyCalendarSync } from '../calendarSync/repository'
import { DEFAULT_DASHBOARD_STATE, loadDashboardState, type CalendarEvent } from '../dashboardState'

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
const now = '2026-12-23T09:00:00.000Z'
const event = (patch: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'local-1', source: 'local', accountId: null, calendarId: null, externalId: null, externalVersion: null, syncStatus: 'local', type: 'event',
  recurrence: 'none', completed: false, title: 'Dentista', date: '2026-12-28', endDate: '2026-12-28', startTime: '10:00', endTime: '11:00', allDay: false,
  timeZone: zone, location: '', notes: '', color: 'sun', reminders: [], createdAt: now, updatedAt: now, ...patch,
})
const account = (provider: 'google' | 'outlook'): CalendarAccount => ({ id: `${provider}-a`, provider, email: '', displayName: '', status: 'connected', enabled: true, lastSyncedAt: null, error: null })
const remote = (provider: 'google' | 'outlook', patch: Partial<RemoteCalendarEvent> = {}): RemoteCalendarEvent => ({
  provider, accountId: `${provider}-a`, calendarId: 'main', externalId: `${provider}-1`, externalVersion: '1', deleted: false, type: 'event', recurrence: 'none', completed: false,
  title: 'Dentista', date: '2026-12-28', endDate: '2026-12-28', startTime: '10:00', endTime: '11:00', allDay: false, timeZone: zone, location: '', notes: '', color: 'sun', reminders: [], updatedAt: now, ...patch,
})
const answer = (patch: Partial<CalendarSyncResult>): CalendarSyncResult => ({ calendars: [], events: [], acknowledgedOutboxIds: [], createdEvents: [], failedOutbox: [], syncedAt: now, ...patch })
const send = (events: CalendarEvent[], provider: 'google' | 'outlook', reply: Partial<CalendarSyncResult>, edited = events) => {
  const settled = settlePublications(edited, pendingPublications(events, account(provider)), answer(reply))
  return applyCalendarSync(settled.events, [], [], account(provider), settled.result)
}
const created = (provider: 'google' | 'outlook', patch: Partial<RemoteCalendarEvent> = {}) => ({ acknowledgedOutboxIds: ['publish:local-1'], createdEvents: [{ eventId: 'local-1', event: remote(provider, patch) }] })

describe('envío de eventos nuevos a Google y Outlook', () => {
  it('no envía nada si no se ha marcado ninguna cuenta, ni tareas o cumpleaños', () => {
    const events = [event(), event({ id: 'tarea', type: 'task', sendTo: ['google'] }), event({ id: 'outlook', sendTo: ['outlook'] })]
    expect(pendingPublications(events, account('google'))).toEqual([])
    expect(withPublishTargets(event({ type: 'birthday' }), ['google'])).not.toHaveProperty('sendTo')
  })

  it('con ambas cuentas conserva el evento local hasta que las dos lo confirman y siempre muestra uno', () => {
    const start = [event({ sendTo: ['google', 'outlook'] })]
    const afterGoogle = send(start, 'google', created('google'))
    expect(afterGoogle.events.map((item) => item.source).sort()).toEqual(['google', 'local'])
    const partial = joinCalendarCopies(afterGoogle.events)
    expect(partial).toHaveLength(1)
    expect(partial[0]).toMatchObject({ source: 'google', pendingCopy: { eventId: 'local-1', providers: ['outlook'] } })

    const afterOutlook = send(afterGoogle.events, 'outlook', created('outlook'))
    expect(afterOutlook.events.map((item) => item.source).sort()).toEqual(['google', 'outlook'])
    const shown = joinCalendarCopies(afterOutlook.events)
    expect(shown).toHaveLength(1)
    expect(shown[0].copies?.map((copy) => copy.provider)).toEqual(['google', 'outlook'])
    expect(shown[0].pendingCopy).toBeUndefined()
  })

  it('no duplica el evento cuando la misma respuesta también lo trae en la lectura', () => {
    const result = send([event({ sendTo: ['google'] })], 'google', { ...created('google'), events: [remote('google')] })
    expect(result.events).toHaveLength(1)
  })

  it('conserva el evento y el motivo si falla el envío, sin perder el otro destino', () => {
    const result = send([event({ sendTo: ['google', 'outlook'] })], 'outlook', { failedOutbox: [{ entryId: 'publish:local-1', code: 'error', error: 'Sin permiso' }] })
    expect(result.events).toEqual([expect.objectContaining({ id: 'local-1', sendTo: ['google', 'outlook'], sendError: 'Sin permiso' })])
  })

  it('una edición hecha durante el envío no se pierde y se vuelve a enviar', () => {
    const start = [event({ sendTo: ['google'] })]
    const edited = [event({ sendTo: ['google'], title: 'Dentista tarde', updatedAt: '2026-12-23T09:01:00.000Z' })]
    const result = send(start, 'google', created('google'), edited)
    expect(result.events).toContainEqual(edited[0])
    expect(publicationKey(pendingPublications(result.events, account('google')))).not.toBe(publicationKey(pendingPublications(start, account('google'))))
  })

  it('una serie se sustituye por sus citas, sin guardar además la serie', () => {
    const result = send([event({ recurrence: 'daily', sendTo: ['google'] })], 'google', { ...created('google', { recurrence: 'daily' }), events: [remote('google', { externalId: 'google-1_1' }), remote('google', { externalId: 'google-1_2', date: '2026-12-29', endDate: '2026-12-29' })] })
    expect(result.events.map((item) => item.externalId)).toEqual(['google-1_1', 'google-1_2'])
  })

  it('una serie pendiente de la segunda cuenta no se muestra encima de sus citas', () => {
    const series = event({ recurrence: 'daily', sendTo: ['outlook'] })
    const google = send([], 'google', { events: [remote('google'), remote('google', { externalId: 'google-2', date: '2026-12-29', endDate: '2026-12-29' })] }).events
    const shown = joinCalendarCopies([series, ...google])
    expect(shown).toHaveLength(2)
    expect(shown.every((item) => item.pendingCopy?.providers[0] === 'outlook')).toBe(true)
  })

  it('vuelve a mostrar las dos copias cuando una cambia y no une eventos de la misma cuenta', () => {
    const google = send([], 'google', { events: [remote('google'), remote('google', { externalId: 'google-2' })] }).events
    const outlook = send([], 'outlook', { events: [remote('outlook', { startTime: '12:00', endTime: '13:00' })] }).events
    expect(joinCalendarCopies([...google, ...outlook])).toHaveLength(3)
  })

  it('une copias expresadas en zonas horarias distintas', () => {
    const google = send([], 'google', { events: [remote('google', { timeZone: 'Europe/Madrid' })] }).events
    const outlook = send([], 'outlook', { events: [remote('outlook', { startTime: '09:00', endTime: '10:00', timeZone: 'UTC' })] }).events
    expect(joinCalendarCopies([...google, ...outlook])).toHaveLength(1)
  })

  it('guarda los destinos pendientes al recargar y descarta valores no válidos', () => {
    const calendarEvents = [event({ sendTo: ['outlook', 'otro' as never], sendError: 'Sin red' }), event({ id: 'normal' }), event({ id: 'tarea', type: 'task', sendTo: ['google'] })]
    const loaded = loadDashboardState(JSON.stringify({ ...DEFAULT_DASHBOARD_STATE, calendarEvents })).calendarEvents
    expect(loaded[0]).toMatchObject({ sendTo: ['outlook'], sendError: 'Sin red' })
    expect(loaded[1]).not.toHaveProperty('sendTo')
    expect(loaded[2]).not.toHaveProperty('sendTo')
  })
})
