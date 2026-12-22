import { AssistantTimeRequired, InvalidAssistantCommandError, type AssistantRequest, type AssistantProposal, type AssistantTimeContext } from './contracts'
import { addDaysToDateKey } from '../calendarRecurrence'
import { txFor, type SupportedLanguage } from '../i18n'
import { parseSpokenTime, spokenHourIn24h, SPOKEN_HOURS as HOURS, type SpokenHalf } from './spokenText'

const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[.!?]$/g, '')

function proposalForTime(text: string, context: AssistantTimeContext, language: SupportedLanguage): AssistantProposal {
  const tx = (key: Parameters<typeof txFor>[1]) => txFor(language, key)
  const value = normalize(text)
  const halfOnly = /^(?:(?:de|por) la\s+)?(manana|tarde|noche)$/.exec(value)
  const spoken = halfOnly ? null : parseSpokenTime(value.replace(/\s+/g, ' '))
  const half = (halfOnly?.[1] as SpokenHalf | undefined) ?? spoken?.half
  let hour = halfOnly ? context.hour : spoken?.hour
  const minute = halfOnly ? context.minute ?? 0 : spoken?.minute ?? 0
  if (hour === undefined || hour > 23 || minute > 59 || (half && (hour < 1 || hour > 12))) throw new AssistantTimeRequired(tx('¿A qué hora? Indica también si es por la mañana o por la tarde, o di cancelar.'), context)
  if (!half && hour >= 1 && hour <= 12 && !spoken?.explicit24h) throw new AssistantTimeRequired(tx('¿Por la mañana o por la tarde? También puedes indicar la hora en formato de 24 horas.'), { ...context, hour, minute })
  hour = spokenHourIn24h(hour, half)
  return { command: { type: 'create_task_reminder', args: { title: context.title, date: context.date, timeZone: context.timeZone, time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` } }, explanation: tx('Preparar una tarea local con aviso. No se guardará hasta confirmarla.') }
}

/** Solo solicita aclaraciones: nunca guarda datos ni programa notificaciones. */
export function interpretTaskReminder(request: AssistantRequest): AssistantProposal | null {
  const language = request.locale.startsWith('en') ? 'en' : 'es'
  const tx = (key: Parameters<typeof txFor>[1]) => txFor(language, key)
  if (request.timeClarification && !/^recu[eé]rdame\b/i.test(request.text)) return proposalForTime(request.text, request.timeClarification, language)
  if (!/^recu[eé]rdame\b/i.test(request.text)) return null
  const parsed = request.text.trim().match(/^recu[eé]rdame\s+(?:el\s+)?(?:pr[oó]ximo\s+)?(pasado ma[ñn]ana|hoy|ma[ñn]ana|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|\d{4}-\d{2}-\d{2})\s+(?:(a las?\s+.*?)\s+)?que\s+(?:vaya\s+a\s+)?(.+)$/i)
  if (!parsed) throw new InvalidAssistantCommandError(tx('Indica el día y qué quieres recordar. Por ejemplo: «Recuérdame el próximo viernes que vaya a comprar pilas».'))
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: request.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(request.now))
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)!.value
  const today = `${part('year')}-${part('month')}-${part('day')}`
  const day = normalize(parsed[1])
  const weekdays = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']
  const weekday = weekdays.indexOf(day)
  const delta = weekday < 0 ? 0 : (weekday - new Date(`${today}T12:00:00Z`).getUTCDay() + 7) % 7 || 7
  const date = weekday >= 0 ? addDaysToDateKey(today, delta) : day === 'hoy' ? today : day === 'manana' ? addDaysToDateKey(today, 1) : day === 'pasado manana' ? addDaysToDateKey(today, 2) : day
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(`${date}T12:00:00Z`)) || new Date(`${date}T12:00:00Z`).toISOString().slice(0, 10) !== date || !parsed[3].trim() || parsed[3].trim().length > 120) throw new InvalidAssistantCommandError(tx('Esa fecha no es válida. Comprueba el día, mes y año.'))
  let title = parsed[3].trim()
  let timeText = parsed[2]
  const trailing = /\s+(a las?\s+(.+))$/i.exec(title)
  const firstTimeWord = trailing ? normalize(trailing[2]).split(/[\s:]/)[0] : ''
  // Preserve ordinary title text such as «mirar a las estrellas».
  if (trailing && (/^\d{1,2}$/.test(firstTimeWord) || HOURS[firstTimeWord] !== undefined)) {
    if (timeText) throw new InvalidAssistantCommandError(tx('He encontrado dos horas. Repite la petición indicando una sola hora.'))
    timeText = trailing[1]
    title = title.slice(0, trailing.index).trim()
  }
  if (!title) throw new InvalidAssistantCommandError(tx('Indica el día y qué quieres recordar. Por ejemplo: «Recuérdame el próximo viernes que vaya a comprar pilas».'))
  const context = { title, date, timeZone: request.timeZone }
  if (!timeText) throw new AssistantTimeRequired(tx('¿A qué hora? Indica también si es por la mañana o por la tarde, o di cancelar.'), context)
  return proposalForTime(timeText, context, language)
}

/** El calendario actual guarda avisos en fecha/hora civiles de la tablet. */
export function taskReminderTime(date: string, time: string, minutesBefore = 60) {
  const value = new Date(`${date}T${time}:00Z`)
  value.setUTCMinutes(value.getUTCMinutes() - minutesBefore)
  return { date: value.toISOString().slice(0, 10), time: value.toISOString().slice(11, 16) }
}

/** Cambia solo la antelación de una propuesta pendiente; no confirma la acción. */
export function reminderLeadTimeMinutes(text: string): number | null {
  const value = normalize(text).replace(/[.!?]+$/, '').replace(/\s+/g, ' ')
  const match = /^(?:(?:avisame|recuerdamelo|cambia el aviso a|change the reminder to|remind me)\s+)?(.+?)\s+(?:antes|before)$/.exec(value)
  if (!match) return null
  const duration = match[1]
  if (duration === 'media hora' || duration === 'half an hour') return 30
  if (duration === 'una hora y media' || duration === 'an hour and a half') return 90
  const amount = /^(\d{1,4}|[a-z]+) (minutos?|minutes?|horas?|hours?|dias?|days?)$/.exec(duration)
  if (!amount) return null
  const words: Record<string, number> = { ...HOURS, cuarenta: 40, cincuenta: 50, un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, quince: 15, treinta: 30, sesenta: 60, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, fifteen: 15, thirty: 30, sixty: 60 }
  const count = /^\d+$/.test(amount[1]) ? Number(amount[1]) : words[amount[1]]
  const multiplier = /^(hora|hour)/.test(amount[2]) ? 60 : /^(dia|day)/.test(amount[2]) ? 1440 : 1
  const minutes = count * multiplier
  return Number.isSafeInteger(minutes) && minutes >= 1 && minutes <= 10080 ? minutes : null
}
