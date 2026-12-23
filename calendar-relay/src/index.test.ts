import { afterEach, describe, expect, it, vi } from 'vitest'

import { connectionSuccessPage } from './connectionSuccess'
import worker, { pullGoogle, pullOutlook, pushOutbox } from './index'

const jsonResponse = (body: unknown, status = 200) => Response.json(body, { status })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('public calendar information', () => {
  it.each([
    ['/', 'Calendarios en Pablo Tablet'],
    ['/privacy', 'Política de privacidad'],
    ['/terms', 'Condiciones de uso'],
  ])('serves %s as a public HTML page', async (path, heading) => {
    const response = await worker.fetch(new Request(`https://calendar.example${path}`), {} as never)

    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toContain('text/html')
    expect(await response.text()).toContain(heading)
  })
})

describe('calendar provider pagination', () => {
  it('recovers an invalid Google cursor and follows every page', async () => {
    const requested: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      const url = String(input)
      requested.push(url)
      if (url.endsWith('/calendarList')) return jsonResponse({ items: [{ id: 'primary', summary: 'Personal', backgroundColor: '#0b8043' }] })
      if (url.includes('syncToken=expired')) return jsonResponse({ error: { message: 'Sync token is no longer valid.' } }, 410)
      if (url.includes('pageToken=page-2')) return jsonResponse({ items: [{ id: 'event-2', summary: 'Segundo', start: { date: '2026-10-14' }, end: { date: '2026-10-15' } }], nextSyncToken: 'fresh-token' })
      return jsonResponse({ items: [{ id: 'event-1', summary: 'Primero', start: { date: '2026-10-13' }, end: { date: '2026-10-14' } }], nextPageToken: 'page-2' })
    }))

    const result = await pullGoogle('access-token', 'account-1', { primary: 'expired' })

    expect(result.events).toHaveLength(2)
    expect(result.cursors.primary).toBe('fresh-token')
    expect(requested.some((url) => url.includes('syncToken=expired'))).toBe(true)
    expect(requested.some((url) => url.includes('timeMin='))).toBe(true)
    expect(requested.some((url) => url.includes('pageToken=page-2'))).toBe(true)
  })

  it('normalizes an Outlook all-day event with an exclusive end date', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      if (String(input).includes('/me/calendars?')) return jsonResponse({ value: [{ id: 'calendar-1', name: 'Trabajo', canEdit: true }] })
      return jsonResponse({ value: [{ id: 'all-day', subject: 'Viaje', isAllDay: true, start: { dateTime: '2026-12-24T00:00:00', timeZone: 'UTC' }, end: { dateTime: '2026-12-26T00:00:00', timeZone: 'UTC' } }] })
    }))
    const result = await pullOutlook('test-token', 'account', {})
    expect(result.events).toMatchObject([{ date: '2026-12-24', endDate: '2026-12-25', allDay: true }])
  })

  it('recovers an invalid Outlook delta link and follows nextLink', async () => {
    const requested: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request) => {
      const url = String(input)
      requested.push(url)
      if (url.includes('/me/calendars?')) return jsonResponse({ value: [{ id: 'calendar-1', name: 'Trabajo', canEdit: true, color: 'lightGreen' }] })
      if (url === 'https://graph.microsoft.com/expired-delta') return jsonResponse({ error: { message: 'Sync state not found.' } }, 410)
      if (url === 'https://graph.microsoft.com/page-2') return jsonResponse({ value: [{ id: 'event-2', subject: 'Segundo', start: { dateTime: '2026-10-14T10:00:00', timeZone: 'Europe/Madrid' }, end: { dateTime: '2026-10-14T11:00:00', timeZone: 'Europe/Madrid' } }], '@odata.deltaLink': 'https://graph.microsoft.com/fresh-delta' })
      return jsonResponse({ value: [{ id: 'event-1', subject: 'Primero', start: { dateTime: '2026-10-13T10:00:00', timeZone: 'Europe/Madrid' }, end: { dateTime: '2026-10-13T11:00:00', timeZone: 'Europe/Madrid' } }], '@odata.nextLink': 'https://graph.microsoft.com/page-2' })
    }))

    const result = await pullOutlook('access-token', 'account-1', { 'calendar-1': 'https://graph.microsoft.com/expired-delta' })

    expect(result.events).toHaveLength(2)
    expect(result.cursors['calendar-1']).toBe('https://graph.microsoft.com/fresh-delta')
    expect(requested).toContain('https://graph.microsoft.com/expired-delta')
    expect(requested.some((url) => url.includes('/calendarView/delta?'))).toBe(true)
    expect(requested).toContain('https://graph.microsoft.com/page-2')
  })
})

describe('outlook recurring events', () => {
  const at = (dateTime: string) => ({ dateTime, timeZone: 'UTC' })
  const occurrence = (id: string, day: string) => ({ id, type: 'occurrence', seriesMasterId: 'series', start: at(`${day}T09:00:00`), end: at(`${day}T10:00:00`) })
  const details = { subject: 'Reunión semanal', bodyPreview: 'Sala 2', location: { displayName: 'Oficina' }, isAllDay: false, isReminderOn: true, reminderMinutesBeforeStart: 15 }
  const master = { id: 'series', type: 'seriesMaster', ...details, start: at('2026-12-02T09:00:00'), end: at('2026-12-02T10:00:00'), recurrence: { pattern: { type: 'weekly', interval: 1 }, range: { type: 'endDate', endDate: '2026-12-30' } } }
  const stubOutlook = (value: unknown[], batch?: (requests: Array<{ id: string; url: string }>) => unknown[]) => {
    const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/me/calendars?')) return jsonResponse({ value: [{ id: 'calendar-1', name: 'Trabajo', canEdit: true }] })
      if (url.endsWith('/$batch')) return jsonResponse({ responses: batch?.(JSON.parse(String(init?.body)).requests) ?? [] })
      return jsonResponse({ value, '@odata.deltaLink': 'https://graph.microsoft.com/delta' })
    })
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }
  const batchCalls = (fetchMock: ReturnType<typeof stubOutlook>) => fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/$batch'))

  it('completes each occurrence from its series and retires the series itself', async () => {
    const fetchMock = stubOutlook([occurrence('first', '2026-12-23'), master, occurrence('second', '2026-12-30')])
    const { events } = await pullOutlook('token', 'account', {}) as { events: Array<Record<string, unknown>> }

    expect(events.filter((event) => !event.deleted)).toMatchObject([
      { externalId: 'first', title: 'Reunión semanal', date: '2026-12-23', startTime: '09:00', recurrence: 'none', location: 'Oficina', notes: 'Sala 2', reminders: [{ date: '2026-12-23', time: '08:45' }] },
      { externalId: 'second', title: 'Reunión semanal', date: '2026-12-30', recurrence: 'none' },
    ])
    expect(events.filter((event) => event.deleted).map((event) => event.externalId)).toEqual(['series'])
    expect(batchCalls(fetchMock)).toHaveLength(0)
  })

  it('keeps the details changed in a single occurrence', async () => {
    stubOutlook([master, { ...occurrence('moved', '2026-12-24'), type: 'exception', subject: 'Reunión especial', isReminderOn: false }])
    const { events } = await pullOutlook('token', 'account', {})

    expect(events[1]).toMatchObject({ title: 'Reunión especial', location: 'Oficina', reminders: [] })
  })

  it('requests in batches the series that an incremental sync does not include', async () => {
    const occurrences = Array.from({ length: 21 }, (_, index) => ({ ...occurrence(`event-${index}`, '2026-12-23'), seriesMasterId: `series-${index}` }))
    const fetchMock = stubOutlook([...occurrences, { ...occurrences[0], id: 'repeated' }], (requests) => requests.map(({ id }) => ({ id, status: 200, body: { ...details, subject: id } })))
    const { events } = await pullOutlook('token', 'account', { 'calendar-1': 'https://graph.microsoft.com/previous-delta' }) as { events: Array<Record<string, unknown>> }

    expect(events.map((event) => event.title)).toEqual([...occurrences.map((item) => item.seriesMasterId), 'series-0'])
    expect(batchCalls(fetchMock)).toHaveLength(2)
  })

  it('tolerates a deleted series but fails when Outlook is temporarily unavailable', async () => {
    const respond = (status: number) => stubOutlook([occurrence('orphan', '2026-12-23')], (requests) => requests.map(({ id }) => ({ id, status, body: {} })))
    respond(404)
    expect((await pullOutlook('token', 'account', {})).events).toHaveLength(1)
    respond(429)
    await expect(pullOutlook('token', 'account', {})).rejects.toThrow('429')
  })
})

describe('account connected page', () => {
  it.each([['google', 'Google'], ['outlook', 'Outlook']] as const)('names the %s account and tells the user to continue on the tablet', (provider, name) => {
    const page = connectionSuccessPage(provider)
    expect(page).toContain('Tu cuenta de ' + name + ' se ha conectado')
    expect(page).toContain('Continúa en la tablet')
  })
})

describe('new events sent from the tablet', () => {
  const event = { title: 'Dentista', notes: '', location: '', recurrence: 'none', date: '2026-12-28', endDate: '2026-12-28', startTime: '10:00', endTime: '11:00', allDay: false, timeZone: 'Europe/Madrid', color: 'sun', reminders: [], calendarId: null, externalId: null }
  const entry = { id: 'publish:local-1', eventId: 'local-1', operation: 'create', event }
  type Call = { method: string; url: string; body: Record<string, unknown> }

  function provider(answer: (call: Call) => Response) {
    const calls: Call[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const call = { method: init?.method ?? 'GET', url: decodeURIComponent(String(input)), body: init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {} }
      calls.push(call)
      return answer(call)
    }))
    return calls
  }

  const googleEvent = (id: unknown, summary = 'Dentista') => ({ id, etag: '1', status: 'confirmed', summary, start: { dateTime: '2026-12-28T10:00:00+01:00', timeZone: 'Europe/Madrid' }, end: { dateTime: '2026-12-28T11:00:00+01:00', timeZone: 'Europe/Madrid' }, updated: '2026-12-23T09:00:00Z' })
  const outlookEvent = (id: string) => ({ id, changeKey: '1', subject: 'Dentista', start: { dateTime: '2026-12-28T09:00:00.0000000', timeZone: 'UTC' }, end: { dateTime: '2026-12-28T10:00:00.0000000', timeZone: 'UTC' } })

  it('creates a Google event in the primary calendar with a stable identifier', async () => {
    const calls = provider((call) => call.url.endsWith('/calendars/primary') ? jsonResponse({ id: 'pablo@example.invalid' }) : jsonResponse(googleEvent(call.body.id)))
    const first = await pushOutbox('google', 'token', 'conn', [entry])
    await pushOutbox('google', 'token', 'conn', [entry])
    const posts = calls.filter((call) => call.method === 'POST')

    expect(posts[0].body.id).toMatch(/^[a-v0-9]{5,1024}$/)
    expect(posts[1].body.id).toBe(posts[0].body.id)
    expect(first).toMatchObject({ acknowledgedOutboxIds: ['publish:local-1'], failedOutbox: [], createdEvents: [{ eventId: 'local-1', event: { calendarId: 'pablo@example.invalid', title: 'Dentista', color: 'sun', deleted: false } }] })
  })

  it('updates the Google event instead of duplicating it when the first answer was lost', async () => {
    const calls = provider((call) => {
      if (call.url.endsWith('/calendars/primary')) return jsonResponse({ id: 'primary-id' })
      if (call.method === 'POST') return jsonResponse({ error: { message: 'The requested identifier already exists.' } }, 409)
      return jsonResponse(googleEvent(call.url.split('/').at(-1), call.method === 'PATCH' ? 'Dentista tarde' : 'Dentista'))
    })
    const result = await pushOutbox('google', 'token', 'conn', [{ ...entry, event: { ...event, title: 'Dentista tarde' } }])

    expect(calls.map((call) => call.method)).toEqual(['GET', 'POST', 'GET', 'PATCH'])
    expect(result.createdEvents).toMatchObject([{ event: { title: 'Dentista tarde' } }])
  })

  it('does not bring back a Google event that was already deleted there', async () => {
    const calls = provider((call) => call.url.endsWith('/calendars/primary') ? jsonResponse({ id: 'primary-id' }) : call.method === 'POST' ? jsonResponse({}, 409) : jsonResponse({ ...googleEvent('x'), status: 'cancelled' }))
    const result = await pushOutbox('google', 'token', 'conn', [entry])

    expect(calls.some((call) => call.method === 'PATCH')).toBe(false)
    expect(result).toMatchObject({ acknowledgedOutboxIds: ['publish:local-1'], createdEvents: [{ event: { deleted: true } }] })
  })

  it('marks the Outlook event and finds it again on a retry', async () => {
    let stored = false
    const calls = provider((call) => {
      if (call.url.includes('/me/calendar?')) return jsonResponse({ id: 'default-id' })
      if (call.method === 'GET') return jsonResponse({ value: stored ? [{ id: 'outlook-1' }] : [] })
      stored = true
      return jsonResponse(outlookEvent('outlook-1'))
    })
    const first = await pushOutbox('outlook', 'token', 'conn', [entry])
    await pushOutbox('outlook', 'token', 'conn', [entry])
    const posts = calls.filter((call) => call.method === 'POST')

    expect(posts).toHaveLength(1)
    expect(posts[0].body).not.toHaveProperty('recurrence')
    expect(posts[0].body).toMatchObject({ transactionId: expect.any(String), singleValueExtendedProperties: [{ value: posts[0].body.transactionId }] })
    expect(calls.filter((call) => call.method === 'PATCH')).toHaveLength(1)
    expect(first.createdEvents).toMatchObject([{ event: { calendarId: 'default-id', externalId: 'outlook-1', startTime: '09:00', timeZone: 'UTC' } }])
  })

  it('reports the failure of one event without stopping the rest', async () => {
    provider((call) => call.url.endsWith('/calendars/primary') ? jsonResponse({ id: 'primary-id' }) : call.body.summary === 'Mal' ? jsonResponse({ error: { message: 'Invalid' } }, 400) : jsonResponse(googleEvent(call.body.id)))
    const result = await pushOutbox('google', 'token', 'conn', [{ ...entry, id: 'publish:bad', eventId: 'bad', event: { ...event, title: 'Mal' } }, entry])

    expect(result.failedOutbox).toEqual([{ entryId: 'publish:bad', code: 'error', error: 'Invalid' }])
    expect(result.acknowledgedOutboxIds).toEqual(['publish:local-1'])
  })
})
