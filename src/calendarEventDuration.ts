import type { CalendarEvent } from './dashboardState'

/** Duración legible de un evento con hora: «30 min», «1 h 30 min» o «26 h». */
export function calendarEventDuration(event: Pick<CalendarEvent, 'date' | 'endDate' | 'startTime' | 'endTime'>) {
  const minutes = Math.max(0, Math.round((new Date(`${event.endDate}T${event.endTime}:00`).getTime() - new Date(`${event.date}T${event.startTime}:00`).getTime()) / 60_000))
  const hours = Math.floor(minutes / 60)
  return [hours > 0 ? `${hours} h` : '', minutes % 60 > 0 || hours === 0 ? `${minutes % 60} min` : ''].filter(Boolean).join(' ')
}
