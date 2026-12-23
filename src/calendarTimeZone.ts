import type { CalendarEvent } from './dashboardState'
import { toLocalDateKey } from './calendarRecurrence'

// Crear un formateador cuesta mil veces más que usarlo y estas funciones se llaman por cada evento.
const TABLET_ZONE_MAX_AGE_MS = 60_000
let tabletZone: { value: string; readAt: number; offset: number } | null = null

export function tabletTimeZone() {
  const at = new Date()
  const offset = at.getTimezoneOffset()
  // Se renueva por si se cambia la zona horaria de la tablet con la aplicación abierta.
  if (!tabletZone || tabletZone.offset !== offset || Math.abs(at.getTime() - tabletZone.readAt) >= TABLET_ZONE_MAX_AGE_MS) {
    tabletZone = { value: Intl.DateTimeFormat().resolvedOptions().timeZone, readAt: at.getTime(), offset }
  }
  return tabletZone.value
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatter(timeZone: string) {
  let format = formatters.get(timeZone)
  if (!format) formatters.set(timeZone, format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }))
  return format
}

function formattedWallTime(format: Intl.DateTimeFormat, at: Date) {
  const parts = format.formatToParts(at)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((value) => value.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`
}

export function calendarDateTimeInZone(date: string, time: string, timeZone: string) {
  const local = new Date(`${date}T${time}:00`)
  if (!timeZone || timeZone === tabletTimeZone()) return local
  try {
    const format = formatter(timeZone)
    const wall = `${date}T${time}`
    const wallMillis = Date.parse(`${wall}:00Z`)
    // Las dos muestras también cubren saltos y horas repetidas por horario de verano.
    const candidates = [-86_400_000, 86_400_000].map((delta) => {
      const sample = wallMillis + delta
      const offset = Date.parse(`${formattedWallTime(format, new Date(sample))}:00Z`) - sample
      return new Date(wallMillis - offset)
    }).sort((a, b) => a.getTime() - b.getTime())
    return candidates.find((candidate) => formattedWallTime(format, candidate) === wall)
      ?? candidates.find((candidate) => formattedWallTime(format, candidate) > wall)
      ?? local
  } catch {
    // Las zonas Windows de instalaciones antiguas requieren una equivalencia IANA.
    return local
  }
}

export function calendarDateInZone(at: Date, timeZone: string) {
  if (!timeZone || timeZone === tabletTimeZone()) return toLocalDateKey(at)
  try { return formattedWallTime(formatter(timeZone), at).slice(0, 10) } catch { return toLocalDateKey(at) }
}

function tabletTime(at: Date) {
  return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
}

// El estado es inmutable: un evento editado es otro objeto y se vuelve a calcular.
const eventsForTablet = new WeakMap<CalendarEvent, { timeZone: string; shown: CalendarEvent }>()

/** Las instancias sincronizadas se presentan en la hora de la tablet sin modificar su origen. */
export function externalEventForTablet(event: CalendarEvent): CalendarEvent {
  if (event.source === 'local' || event.source === 'native' || event.allDay || event.recurrence !== 'none') return event
  const timeZone = tabletTimeZone()
  if (event.timeZone === timeZone) return event
  const cached = eventsForTablet.get(event)
  if (cached?.timeZone === timeZone) return cached.shown
  const shown = convertToTabletTime(event, timeZone)
  eventsForTablet.set(event, { timeZone, shown })
  return shown
}

function convertToTabletTime(event: CalendarEvent, timeZone: string): CalendarEvent {
  try { formatter(event.timeZone) } catch { return event }
  const start = calendarDateTimeInZone(event.date, event.startTime, event.timeZone)
  const end = calendarDateTimeInZone(event.endDate, event.endTime, event.timeZone)
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return event
  return { ...event, date: toLocalDateKey(start), endDate: toLocalDateKey(end), startTime: tabletTime(start), endTime: tabletTime(end), timeZone }
}
