import { calendarDateInZone, calendarDateTimeInZone } from './calendarTimeZone'
import type { CalendarEvent } from './dashboardState'
import { addDaysToDateKey, calendarOccurrenceForDate, calendarOccurrenceIndexNear, calendarOccurrenceStart, dateKeyToDayNumber, eventForOccurrence } from './calendarRecurrence'

export function calendarReminderOccurrences(event: CalendarEvent, reminder: CalendarEvent['reminders'][number], now: number, countLimit?: number) {
  const count = event.recurrence === 'daily' || event.recurrence === 'weekly' ? 40 : event.recurrence === 'monthly' ? 24 : event.recurrence === 'yearly' ? 10 : 1
  // Los recordatorios tienen fecha y hora civil, por lo que conservan la hora
  // elegida cuando una serie cruza el cambio de horario de verano.
  const timeZone = event.source === 'local' || event.source === 'native' ? Intl.DateTimeFormat().resolvedOptions().timeZone : event.timeZone
  const reminderDayOffset = dateKeyToDayNumber(reminder.date) - dateKeyToDayNumber(event.date)
  const occurrence = (index: number) => {
    const occurrenceDate = calendarOccurrenceStart(event, index)
    const reminderDate = addDaysToDateKey(occurrenceDate, reminderDayOffset)
    return { index, occurrenceDate, at: calendarDateTimeInZone(reminderDate, reminder.time, timeZone) }
  }
  // Keep the original recurrence index in notification IDs as the window moves.
  let firstIndex = calendarOccurrenceIndexNear(event, addDaysToDateKey(calendarDateInZone(new Date(now), timeZone), -reminderDayOffset))
  if (event.recurrence !== 'none') {
    while (occurrence(firstIndex).at.getTime() <= now) firstIndex += 1
  }
  return Array.from({ length: countLimit === undefined ? count : Math.min(count, countLimit) }, (_, offset) => occurrence(firstIndex + offset))
}


export function clockMinutes(time: string) {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

/** Mueve los avisos lo mismo que se ha movido el evento, también si cruzan la medianoche. */
export function shiftReminders(reminders: CalendarEvent['reminders'], offsetMinutes: number) {
  return reminders.map((reminder) => {
    const total = clockMinutes(reminder.time) + offsetMinutes
    const minutes = ((total % 1440) + 1440) % 1440
    return { ...reminder, date: addDaysToDateKey(reminder.date, Math.floor(total / 1440)), time: `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}` }
  })
}

export function calendarReminderKey(eventId: string, reminderId: string, index: number) {
  return `calendar:${eventId}:${reminderId}:${index}`
}

export function dueCalendarReminders(events: CalendarEvent[], now: Date, windowMs = 35_000) {
  const cutoff = now.getTime() - windowMs
  return events.filter(event => event.type !== 'task' || !event.completed).flatMap(event =>
    event.reminders.flatMap(reminder => calendarReminderOccurrences(event, reminder, cutoff, 1).filter(occurrence => occurrence.at.getTime() > cutoff && occurrence.at.getTime() <= now.getTime()).map(occurrence => ({
      key: calendarReminderKey(event.id, reminder.id, occurrence.index), event: eventForOccurrence(event, calendarOccurrenceForDate(event, occurrence.occurrenceDate)!), occurrence,
    }))),
  ).sort((a, b) => a.occurrence.at.getTime() - b.occurrence.at.getTime())
}
