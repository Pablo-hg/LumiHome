import { describe, expect, it, vi } from 'vitest'
import { externalEventForTablet } from '../calendarTimeZone'
import { calendarOccurrenceForDate, addDaysToDateKey } from '../calendarRecurrence'
import { getUpcomingCalendarGroups } from '../calendarUpcoming'
import type { CalendarEvent } from '../dashboardState'

const event = (index: number): CalendarEvent => ({
  id: `google:${index}`, source: 'google', accountId: 'cuenta', calendarId: 'principal', externalId: String(index), externalVersion: null,
  syncStatus: 'synced', type: 'event', recurrence: 'none', completed: false, title: `Evento ${index}`,
  date: addDaysToDateKey('2026-06-01', index), endDate: addDaysToDateKey('2026-06-01', index), startTime: '10:00', endTime: '11:00',
  allDay: false, timeZone: index % 2 ? 'Asia/Tokyo' : 'America/New_York', location: '', notes: '', color: 'sun', reminders: [], createdAt: '', updatedAt: '',
})

describe('coste del calendario con cuentas conectadas', () => {
  it('no crea formateadores de fecha por cada evento y día', () => {
    const events = Array.from({ length: 500 }, (_, index) => event(index))
    const now = new Date('2026-12-23T12:00:00')
    const paint = () => {
      getUpcomingCalendarGroups(events, now, '12:00', 3)
      for (let day = 0; day < 28; day += 1) events.map(externalEventForTablet).forEach((item) => calendarOccurrenceForDate(item, addDaysToDateKey('2026-12-21', day)))
    }
    const created = vi.spyOn(Intl, 'DateTimeFormat')
    paint()
    // Una por zona horaria y las consultas de la zona de la tablet, no una por evento.
    expect(created.mock.calls.length).toBeLessThan(10)
    created.mockClear()
    paint()
    expect(created).not.toHaveBeenCalled()
    created.mockRestore()
  })

  it('recalcula un evento editado aunque conserve su identificador', () => {
    const original = event(0)
    const shown = externalEventForTablet(original)
    expect(externalEventForTablet(original)).toBe(shown)
    expect(externalEventForTablet({ ...original, title: 'Otro título' }).title).toBe('Otro título')
  })
})
