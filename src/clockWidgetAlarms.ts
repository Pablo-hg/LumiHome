import type { Alarm } from './dashboardState'
import { tx } from './i18n'

export function timeUntilAlarm(nextAt: Date, now: Date) {
  const total = Math.max(1, Math.ceil((nextAt.getTime() - now.getTime()) / 60_000))
  const days = Math.floor(total / 1440)
  const hours = Math.floor((total % 1440) / 60)
  const minutes = total % 60
  const parts = days > 0 ? [`${days} d`, hours > 0 ? `${hours} h` : ''] : [hours > 0 ? `${hours} h` : '', minutes > 0 ? `${minutes} min` : '']
  return tx('Suena en {{time}}', { time: parts.filter(Boolean).join(' ') })
}

export function getUpcomingWidgetAlarms(alarms: Alarm[], now: Date) {
  return alarms.filter(alarm => alarm.enabled).flatMap(alarm => {
    const [hours, minutes] = alarm.time.split(':').map(Number)
    for (let offset = 0; offset <= 7; offset++) {
      const nextAt = new Date(now)
      nextAt.setDate(now.getDate() + offset)
      nextAt.setHours(hours, minutes, 0, 0)
      if (nextAt > now && alarm.weekdays.includes((nextAt.getDay() + 1) as Alarm['weekdays'][number])) return [{ alarm, nextAt }]
    }
    return []
  }).sort((a, b) => a.nextAt.getTime() - b.nextAt.getTime() || a.alarm.id.localeCompare(b.alarm.id))
}
