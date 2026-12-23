import { externalEventForTablet } from './calendarTimeZone'
import { dateKeyToDayNumber } from './calendarRecurrence'
import type { CalendarEvent, CalendarEventCopy } from './dashboardState'

const copyOf = ({ source, accountId, calendarId }: CalendarEvent): CalendarEventCopy => ({ provider: source === 'google' ? 'google' : 'outlook', accountId, calendarId })

const contentKey = (event: CalendarEvent, withDate: boolean) => {
  const shown = externalEventForTablet(event)
  const days = dateKeyToDayNumber(shown.endDate) - dateKeyToDayNumber(shown.date)
  return JSON.stringify([shown.title.trim(), withDate ? shown.date : '', days, shown.allDay, ...(shown.allDay ? [] : [shown.startTime, shown.endTime])])
}

/**
 * Une en un solo evento las copias idénticas de Google y Outlook, y el envío que aún les falte.
 * Es solo para mostrar: si una copia cambia en su calendario deja de coincidir y vuelven a verse las dos.
 */
export function joinCalendarCopies(events: CalendarEvent[]): CalendarEvent[] {
  const isExternal = (event: CalendarEvent) => (event.source === 'google' || event.source === 'outlook') && event.recurrence === 'none' && event.syncStatus === 'synced'
  const google = events.filter((event) => event.source === 'google' && isExternal(event))
  const outlook = events.filter((event) => event.source === 'outlook' && isExternal(event))
  const pending = events.filter((event) => event.source === 'local' && event.sendTo?.length)
  if (pending.length === 0 && (google.length === 0 || outlook.length === 0)) return events

  const hidden = new Set<string>()
  const joined = new Map<string, CalendarEvent>()
  const outlookByKey = new Map<string, CalendarEvent[]>()
  for (const event of outlook) {
    const key = contentKey(event, true)
    outlookByKey.set(key, [...outlookByKey.get(key) ?? [], event])
  }
  for (const event of google) {
    const twin = outlookByKey.get(contentKey(event, true))?.shift()
    if (!twin) continue
    hidden.add(twin.id)
    joined.set(event.id, { ...event, reminders: event.reminders.length > 0 ? event.reminders : twin.reminders, copies: [copyOf(event), copyOf(twin)] })
  }

  if (pending.length > 0) {
    const shown = [...google, ...outlook].filter((event) => !hidden.has(event.id))
    for (const event of pending) {
      const series = event.recurrence !== 'none'
      const key = contentKey(event, !series)
      const matches = shown.filter((candidate) => contentKey(candidate, !series) === key && (!series || externalEventForTablet(candidate).date >= event.date) && !event.sendTo!.includes(copyOf(candidate).provider))
      if (matches.length === 0) continue
      hidden.add(event.id)
      for (const match of series ? matches : matches.slice(0, 1)) {
        const current = joined.get(match.id) ?? match
        joined.set(match.id, { ...current, copies: current.copies ?? [copyOf(match)], pendingCopy: { eventId: event.id, providers: event.sendTo!, error: event.sendError ?? null } })
      }
    }
  }
  return events.filter((event) => !hidden.has(event.id)).map((event) => joined.get(event.id) ?? event)
}
