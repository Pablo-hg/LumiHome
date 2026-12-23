import type { CalendarEvent } from '../dashboardState'
import type { CalendarAccount, CalendarOutboxEntry, CalendarProviderId, CalendarSyncResult } from './contracts'

export const CALENDAR_PROVIDERS: CalendarProviderId[] = ['google', 'outlook']

/** Las tareas y los cumpleaños perderían su tipo al pasar por Google u Outlook, así que se quedan en la tablet. */
export const canPublishCalendarEvent = (event: Pick<CalendarEvent, 'source' | 'type'>) => event.source === 'local' && event.type === 'event'

export const connectedCalendarProviders = (accounts: CalendarAccount[]) =>
  CALENDAR_PROVIDERS.filter((provider) => accounts.some((account) => account.provider === provider && account.enabled))

export const withPublishTargets = (event: CalendarEvent, targets: CalendarProviderId[]): CalendarEvent => {
  const { sendTo: _sendTo, sendError: _sendError, ...rest } = event
  return targets.length > 0 && canPublishCalendarEvent(event) ? { ...rest, sendTo: targets } : rest
}

/** Los envíos salen del propio evento: así también funcionan los que guarda el móvil. */
export function pendingPublications(events: CalendarEvent[], account: CalendarAccount): CalendarOutboxEntry[] {
  return events.filter((event) => canPublishCalendarEvent(event) && event.sendTo?.includes(account.provider)).map((event) => ({
    id: `publish:${event.id}`, accountId: account.id, provider: account.provider, eventId: event.id, operation: 'create',
    event, expectedVersion: null, createdAt: event.updatedAt, attempts: 0, lastError: null,
  }))
}

export const publicationKey = (entries: CalendarOutboxEntry[]) => entries.map((entry) => `${entry.eventId}@${entry.createdAt}`).join('|')

/**
 * Aplica la respuesta de los envíos. El evento local se retira cuando ya no le queda ninguna cuenta pendiente:
 * a partir de ahí lo sustituyen las copias que devuelven Google y Outlook.
 */
export function settlePublications(events: CalendarEvent[], sent: CalendarOutboxEntry[], result: CalendarSyncResult) {
  const sentByEventId = new Map(sent.map((entry) => [entry.eventId, entry]))
  const acknowledged = new Set(result.acknowledgedOutboxIds)
  const failures = new Map(result.failedOutbox.map((failure) => [failure.entryId, failure.error]))
  const published = result.createdEvents.filter((created) => sentByEventId.has(created.eventId)).map((created) => created.event)
  return {
    events: events.flatMap((event) => {
      const entry = sentByEventId.get(event.id)
      // Si se ha editado durante el envío sigue pendiente, y el siguiente intento actualiza la copia.
      if (!entry || event.source !== 'local' || event.updatedAt !== entry.event?.updatedAt) return [event]
      if (acknowledged.has(entry.id)) {
        const remaining = (event.sendTo ?? []).filter((provider) => provider !== entry.provider)
        return remaining.length > 0 ? [withPublishTargets(event, remaining)] : []
      }
      const error = failures.get(entry.id)
      return error ? [{ ...event, sendError: error }] : [event]
    }),
    result: {
      ...result,
      // Una serie llega como citas sueltas en la lectura; guardar además la serie la mostraría dos veces.
      events: [...result.events, ...published.filter((event) => event.recurrence === 'none')],
      createdEvents: result.createdEvents.filter((created) => !sentByEventId.has(created.eventId)),
      acknowledgedOutboxIds: result.acknowledgedOutboxIds.filter((id) => !sent.some((entry) => entry.id === id)),
    },
  }
}
