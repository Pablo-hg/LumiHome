import { useEffect, useRef, type ReactNode } from 'react'
import { AlignLeft, Clock3, MapPin, RefreshCw, X } from 'lucide-react'
import type { CalendarEvent } from '../dashboardState'
import type { SyncedCalendar } from '../calendarSync/contracts'
import { providerLabel } from '../calendarSync/repository'
import { calendarEventDuration } from '../calendarEventDuration'
import { dateFormatter, tx } from '../i18n'

interface Props {
  event: CalendarEvent
  calendars: SyncedCalendar[]
  mark: ReactNode
  onCancelPublication?: (eventId: string) => void
  onClose: () => void
}

const longDate = (date: string) => {
  const value = dateFormatter({ weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${date}T12:00:00`))
  return value.charAt(0).toUpperCase() + value.slice(1)
}

/** Ficha de solo lectura de un evento de Google u Outlook, ya convertido a la hora de la tablet. */
export function CalendarEventDetails({ event, calendars, mark, onCancelPublication, onClose }: Props) {
  const closeButton = useRef<HTMLButtonElement>(null)
  const provider = event.source === 'google' ? 'google' : 'outlook'
  const copies = event.copies ?? [{ provider, accountId: event.accountId, calendarId: event.calendarId } as const]
  const calendarNames = copies.map((copy) => {
    const calendar = calendars.find((item) => item.provider === copy.provider && item.accountId === copy.accountId && item.remoteId === copy.calendarId)
    return calendar ? `${calendar.name} · ${providerLabel(copy.provider)}` : providerLabel(copy.provider)
  })
  const pending = event.pendingCopy
  const pendingNames = pending?.providers.map(providerLabel).join(', ')
  const multiDay = event.date !== event.endDate

  useEffect(() => {
    const previous = document.activeElement
    closeButton.current?.focus({ preventScroll: true })
    return () => { if (previous instanceof HTMLElement) previous.focus({ preventScroll: true }) }
  }, [])

  return <div className="event-details-backdrop" onClick={(click) => { if (click.target === click.currentTarget) onClose() }} onKeyDown={(key) => { if (key.key === 'Escape') onClose() }}>
    <section className={`event-details event-${event.color}`} role="dialog" aria-modal="true" aria-label={tx('Detalles del evento')}>
      <header><h2>{event.title || tx('Evento')}</h2><button ref={closeButton} type="button" className="event-details-close" onClick={onClose} aria-label={tx('Cerrar')}><X size={22} /></button></header>
      <dl>
        <div><dt aria-label={tx('Fecha y hora')}><Clock3 size={20} /></dt><dd className="event-details-when">
          {multiDay ? `${longDate(event.date)} – ${longDate(event.endDate)}` : longDate(event.date)}
          <span>{event.allDay ? tx('Todo el día') : `${event.startTime} – ${event.endTime} · ${calendarEventDuration(event)}`}</span>
        </dd></div>
        {event.location ? <div><dt aria-label={tx('Lugar')}><MapPin size={20} /></dt><dd>{event.location}</dd></div> : null}
        {event.notes ? <div><dt aria-label={tx('Notas')}><AlignLeft size={20} /></dt><dd className="event-details-notes">{event.notes}</dd></div> : null}
        {event.syncStatus !== 'synced' ? <div role="status"><dt><RefreshCw size={20} /></dt><dd>{tx('Hay cambios externos pendientes de sincronización o revisión.')}</dd></div> : null}
        {pending ? <div role="status"><dt><RefreshCw size={20} /></dt><dd>
          {pending.error ? tx('No se ha podido enviar a {{name}}: {{error}}', { name: pendingNames, error: pending.error }) : tx('Pendiente de enviar a {{name}}.', { name: pendingNames })}
          {onCancelPublication ? <button type="button" className="event-details-cancel" onClick={() => onCancelPublication(pending.eventId)}>{tx('No enviar a {{name}}', { name: pendingNames })}</button> : null}
        </dd></div> : null}
      </dl>
      <footer>{mark}<span>{calendarNames.map((name) => <strong key={name}>{name}</strong>)}{copies.length > 1 ? tx('Para cambiarlo en los dos, edítalo en Google y en Outlook.') : tx('Para cambiarlo, edítalo en {{name}}.', { name: providerLabel(provider) })}</span></footer>
    </section>
  </div>
}
