/** Comprensión compartida de horas, días y respuestas habladas. No ejecuta acciones. */

export const plainText = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[¿?¡!.,;]/g, ' ').trim().replace(/\s+/g, ' ')

const CONFIRM = '(?:si|vale|ok|okay|okey|claro|perfecto|correcto|genial|adelante|hazlo|guardalo|de acuerdo|confirmo|confirmar|confirma|me parece bien|me parece perfecto|esta bien|asi esta bien|yes|sure|confirm|sounds good)'
const CANCEL = '(?:no|cancelo|cancelar|cancela|cancelalo|dejalo|mejor no|olvidalo|cancel|forget it|never mind)'
const CONFIRM_ANSWER = new RegExp(`^${CONFIRM}(?: (?:${CONFIRM}|que si|por favor|gracias|please))*$`)
const CANCEL_ANSWER = new RegExp(`^${CANCEL}(?: (?:${CANCEL}|gracias|thanks))*$`)
const EDIT_ANSWER = /^(?:(?:no|si) )?(?:edito|editar|edita|editalo|edit|modificar|modifico|modificalo|modificamos|lo modificamos|quiero modificarlo|cambiar|cambialo)$/

export const isSpokenConfirmation = (answer: string) => CONFIRM_ANSWER.test(plainText(answer))
export const isSpokenCancellation = (answer: string) => CANCEL_ANSWER.test(plainText(answer))
export const isSpokenEdit = (answer: string) => EDIT_ANSWER.test(plainText(answer))

const BOTH_CALENDARS = /\b(?:ambos|ambas|los dos|las dos|todo|todos|both)\b/
const LOCAL_ONLY = /^(?:solo |solamente )?(?:aqui|en local|local|(?:en )?(?:la|esta) tablet|en ninguno|ninguno|ninguna|only here|here|locally|neither|this tablet)(?: solo| nada mas)?$/

/** Destino dicho por voz: lista vacía si es solo la tablet, o null si la respuesta no habla de ello. */
export function spokenCalendarTargets(answer: string): Array<'google' | 'outlook'> | null {
  const text = plainText(answer).replace(/^(?:si|vale|guardalo|ponlo|subelo|mejor|yes)(?: |$)/, '')
  if (LOCAL_ONLY.test(text) || /^(?:solo|solamente|only) (?:aqui|en (?:la|esta) tablet|en local|here)$/.test(text)) return []
  if (/^(?:no|ni|sin|not)\b/.test(text)) return null
  const google = /\b(?:google|gugel|gmail)\b/.test(text)
  const outlook = /\b(?:outlook|autluk|out look)\b/.test(text)
  if (google || outlook) return [...(google ? ['google' as const] : []), ...(outlook ? ['outlook' as const] : [])]
  return text.split(' ').length <= 4 && BOTH_CALENDARS.test(text) ? ['google', 'outlook'] : null
}

export const SPOKEN_HOURS: Record<string, number> = { cero: 0, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuna: 21, veintidos: 22, veintitres: 23 }

const HOUR_WORD = `\\d{1,2}|${Object.keys(SPOKEN_HOURS).join('|')}`
/** Hora en texto ya normalizado: «7», «7:30», «siete y media», «8 menos cuarto», con franja opcional. */
export const SPOKEN_TIME_PATTERN = `(?:${HOUR_WORD})(?::\\d{2}| y (?:media|cuarto)| menos cuarto)?(?: horas?)?(?: en punto)?(?: (?:de|por) la (?:manana|tarde|noche|madrugada)| ?(?:am|pm))?`

export type SpokenHalf = 'manana' | 'tarde' | 'noche'
export interface SpokenTime { hour: number; minute: number; half?: SpokenHalf; explicit24h: boolean }

export function parseSpokenTime(text: string): SpokenTime | null {
  const match = new RegExp(`^(?:(?:(?:a|para) )?las? |at )?(${HOUR_WORD})(?::(\\d{2})| y (media|cuarto)| (menos) cuarto)?( horas?)?(?: en punto)?(?: (?:de|por) la (manana|tarde|noche|madrugada)| ?(am|pm))?$`).exec(text)
  if (!match) return null
  let hour = /^\d/.test(match[1]) ? Number(match[1]) : SPOKEN_HOURS[match[1]]
  let minute = Number(match[2] ?? (match[3] === 'media' ? 30 : match[3] === 'cuarto' ? 15 : 0))
  if (match[4]) {
    // «La una menos cuarto» son las 12:45.
    hour = hour === 0 ? 23 : hour === 1 ? 12 : hour - 1
    minute = 45
  }
  if (hour > 23 || minute > 59) return null
  const half = match[6] === 'madrugada' || match[7] === 'am' ? 'manana' : match[7] === 'pm' ? 'tarde' : match[6] as SpokenHalf | undefined
  if (half && (hour < 1 || hour > 12)) return null
  return { hour, minute, half, explicit24h: match[1].startsWith('0') || Boolean(match[5]) && hour > 12 }
}

export function spokenHourIn24h(hour: number, half: SpokenHalf | undefined) {
  if (half === 'tarde') return hour % 12 + 12
  if (half === 'noche') return hour === 12 ? 0 : hour <= 5 ? hour : hour + 12
  return hour
}

/** Días de alarma con la numeración de Android: 1 es domingo y 7 es sábado. */
const ALARM_DAYS: Record<string, number> = { domingo: 1, domingos: 1, lunes: 2, martes: 3, miercoles: 4, jueves: 5, viernes: 6, sabado: 7, sabados: 7 }

export function parseSpokenDays(text: string): number[] | null {
  const value = text.replace(/^(?:para|on) /, '').trim()
  if (!value || /^(?:todos los dias|cada dia|diaria|a diario|every day)$/.test(value)) return [1, 2, 3, 4, 5, 6, 7]
  if (/^(?:de lunes a viernes|entre semana|los dias laborables|on weekdays|weekdays|monday to friday)$/.test(value)) return [2, 3, 4, 5, 6]
  if (/^(?:los fines de semana|el fin de semana|weekends)$/.test(value)) return [1, 7]
  if (!/^los /.test(value)) return null
  const names = value.slice(4).split(/ y | /).filter((name) => name !== 'los')
  const days = names.map((name) => ALARM_DAYS[name])
  return days.length > 0 && days.every((day) => day !== undefined) ? [...new Set(days)].sort((a, b) => a - b) : null
}

/** Unidades habituales de duración: «media hora», «hora y media», «10 min». */
export const expandSpokenDuration = (text: string) => text
  .replace(/\b(?:una |1 )?hora y media\b/g, '1 hora y 30 minutos')
  .replace(/\bhoras y media\b/g, 'horas y 30 minutos')
  .replace(/\bhora y cuarto\b/g, 'hora y 15 minutos')
  .replace(/\bhoras y cuarto\b/g, 'horas y 15 minutos')
  .replace(/\btres cuartos de hora\b/g, '45 minutos')
  .replace(/\b(?:un )?cuarto de hora\b/g, '15 minutos')
  .replace(/\bmedia hora\b/g, '30 minutos')
  .replace(/\bminuto y medio\b/g, 'minuto y 30 segundos')
  .replace(/\bminutos y medio\b/g, 'minutos y 30 segundos')
  .replace(/(\d|\b)\s*mins?\b/g, '$1 minutos')
  .replace(/(\d|\b)\s*segs?\b/g, '$1 segundos')
  .replace(/\s+/g, ' ')
