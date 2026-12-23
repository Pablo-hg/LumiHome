import { addDaysToDateKey } from '../calendarRecurrence'
import { txFor } from '../i18n'
import type { TranslationKey } from '../i18n/translations'
import { AssistantTimeRequired, InvalidAssistantCommandError, type AssistantProposal, type AssistantRequest, type AssistantTimeContext } from './contracts'
import { parseSpokenTime, plainText, spokenHourIn24h, SPOKEN_HOURS, SPOKEN_TIME_PATTERN, type SpokenHalf, type SpokenTime } from './spokenText'

/**
 * Formas cotidianas de pedir lo que el intérprete ya sabe hacer. Devuelve otra frase que sí entiende
 * o una propuesta; como el resto del intérprete, nunca ejecuta nada.
 */
export type EverydayResult = { text: string; timerLabel?: string } | AssistantProposal

/** Quita acentos sin cambiar la longitud, para poder recortar el texto original por posición. */
export const fold = (text: string) => Array.from(text, (char) => {
  const plain = char.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  return plain.length === char.length ? plain : char
}).join('')

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
/** Días que se pueden nombrar, en texto sin acentos. */
export const SPOKEN_DAY_PATTERN = `pasado manana|hoy|manana|(?:proximo )?(?:${WEEKDAYS.join('|')})(?: (?:de la )?(?:semana que viene|proxima semana)| que viene)?|(?:\\d{1,2}|uno|primero|${Object.keys(SPOKEN_HOURS).join('|')}) de (?:${MONTHS.join('|')})(?: de \\d{4})?|\\d{4}-\\d{2}-\\d{2}`
const DATE_PATTERN = new RegExp(`(?:^|[\\s,])((?:para |de |del )?(?:el |este |la )?(?:dia )?(${SPOKEN_DAY_PATTERN})(?: (?:por|a) la (manana|tarde|noche)| al (mediodia))?|(?:para )?esta (tarde|noche))(?=$|[\\s,.:;])`)
const RANGE_PATTERN = new RegExp(`(?:^|[\\s,])((?:de|desde) (?:las? )?(${SPOKEN_TIME_PATTERN}) (?:a|hasta) (?:las? )?(${SPOKEN_TIME_PATTERN}))(?=$|[\\s,.:;])`)
const TIME_PATTERN = new RegExp(`(?:^|[\\s,])((?:(?:para|sobre) las?|a las?) (${SPOKEN_TIME_PATTERN}))(?=$|[\\s,.:;])`)

const twoDigits = (value: number) => String(value).padStart(2, '0')
const clock = (hour: number, minute: number) => `${twoDigits(hour)}:${twoDigits(minute)}`

export function localNow(request: AssistantRequest) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: request.timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(request.now))
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? ''
  return { today: `${part('year')}-${part('month')}-${part('day')}`, time: `${part('hour')}:${part('minute')}` }
}

/** Fecha escrita sin acentos. Un día de la semana es siempre el próximo, nunca hoy. */
export function spokenDate(value: string, today: string): string | null {
  if (value === 'hoy') return today
  if (value === 'manana') return addDaysToDateKey(today, 1)
  if (value === 'pasado manana') return addDaysToDateKey(today, 2)
  const weekday = WEEKDAYS.indexOf(value.replace(/^proximo | .*$/g, ''))
  const currentWeekday = new Date(`${today}T12:00:00Z`).getUTCDay()
  if (weekday >= 0 && value.includes('semana')) return addDaysToDateKey(today, 7 - (currentWeekday + 6) % 7 + (weekday + 6) % 7)
  if (weekday >= 0) return addDaysToDateKey(today, (weekday - currentWeekday + 7) % 7 || 7)
  let date = value
  const named = /^(\S+) de (\S+)(?: de (\d{4}))?$/.exec(value)
  if (named) {
    const day = /^\d/.test(named[1]) ? Number(named[1]) : named[1] === 'primero' ? 1 : SPOKEN_HOURS[named[1]]
    const inYear = (year: string | number) => `${year}-${twoDigits(MONTHS.indexOf(named[2]) + 1)}-${twoDigits(day)}`
    date = inYear(named[3] ?? today.slice(0, 4))
    if (!named[3] && date < today) date = inYear(Number(today.slice(0, 4)) + 1)
  }
  const parsed = new Date(`${date}T12:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null
}

export interface SpokenWhen { rest: string; date?: string; half?: SpokenHalf; time?: SpokenTime; end?: SpokenTime; invalidDate?: boolean }

/** Separa cuándo de qué: «dentista el viernes a las cinco de la tarde» deja «dentista». */
export function extractWhen(text: string, today: string): SpokenWhen {
  const result: SpokenWhen = { rest: text }
  const cut = (match: RegExpExecArray) => {
    const start = match.index + match[0].length - match[1].length
    result.rest = `${result.rest.slice(0, start)} ${result.rest.slice(start + match[1].length)}`
  }
  // La hora va antes: «a las 9 de la mañana» no habla del día de mañana.
  const range = RANGE_PATTERN.exec(fold(result.rest))
  if (range) {
    const start = parseSpokenTime(range[2])
    const end = parseSpokenTime(range[3])
    if (start && end) { result.time = start; result.end = end; cut(range) }
  } else {
    const time = TIME_PATTERN.exec(fold(result.rest))
    const parsed = time && parseSpokenTime(time[2])
    if (time && parsed) { result.time = parsed; cut(time) }
  }
  const date = DATE_PATTERN.exec(fold(result.rest))
  if (date) {
    const half = date[3] ?? date[5]
    if (half) result.half = half as SpokenHalf
    if (date[2]) {
      const parsed = spokenDate(date[2], today)
      if (parsed) result.date = parsed
      else result.invalidDate = true
    } else result.date = today
    if (date[4] && !result.time) result.time = { hour: 12, minute: 0, explicit24h: true }
    cut(date)
  }
  result.rest = result.rest.replace(/\s+/g, ' ').replace(/\s+([,.:;])/g, '$1').trim()
  return result
}

/** Limpia los enlaces que quedan sueltos al quitar la fecha y la hora. */
const tidyTitle = (text: string) => {
  let title = text.trim()
  for (let previous = ''; previous !== title;) {
    previous = title
    title = title.replace(/^[\s,.:;]+|[\s,.:;?!]+$/g, '').replace(/^(?:que|de que|de|del|para)\s+/i, '').replace(/^(?:vaya a|tengo que|tengo|hay)\s+/i, '').replace(/\s+(?:que|de|del|para|el|y)$/i, '')
  }
  return title
}

/** «7 de la tarde» es una hora; un simple «7» puede ser dos, salvo que hoy solo quede una por venir. */
function resolveTime(when: SpokenWhen, date: string, now: { today: string; time: string }): string | null {
  const { time } = when
  if (!time) return null
  const half = time.half ?? (time.hour >= 1 && time.hour <= 12 ? when.half : undefined)
  if (half || time.explicit24h || time.hour === 0 || time.hour > 12) return clock(spokenHourIn24h(time.hour, half), time.minute)
  if (date !== now.today) return null
  const morning = clock(time.hour % 12, time.minute)
  const afternoon = clock(time.hour % 12 + 12, time.minute)
  return morning <= now.time && afternoon > now.time ? afternoon : null
}

const oneHourLater = (time: string) => time >= '23:00' ? '23:59' : clock(Number(time.slice(0, 2)) + 1, Number(time.slice(3)))

/** Propuesta con hora ya resuelta: un aviso o, si es una cita, un evento de una hora. */
export function timedProposal(context: AssistantTimeContext, time: string, request: Pick<AssistantRequest, 'locale'>, endTime?: string): AssistantProposal {
  const tx = (key: TranslationKey) => txFor(request.locale.startsWith('en') ? 'en' : 'es', key)
  const { title, date, timeZone } = context
  return context.event
    ? { command: { type: 'create_event', args: { title, date, timeZone, startTime: time, endTime: endTime ?? oneHourLater(time) } }, explanation: tx('Preparar un evento en el calendario local. Revisa sus datos antes de confirmar.') }
    : { command: { type: 'create_task_reminder', args: { title, date, timeZone, time } }, explanation: tx('Preparar una tarea local con aviso. No se guardará hasta confirmarla.') }
}

const DURATION = '(?:un|una|media|tres cuartos|\\d+|[a-z]+(?: y [a-z]+)?) ?(?:de hora|cuarto de hora|horas?|minutos?|mins?|segundos?|segs?)(?: y (?:media|medio|cuarto|(?:\\d+|[a-z]+(?: y [a-z]+)?) ?(?:minutos?|segundos?)))?'
const ACTION_VERB = /^\S{2,}(?:ar|er|ir)(?:me|lo|la|los|las|le|les|se)?(?:\s|$)/

/** Trato y muletillas que no cambian la petición. */
export function withoutCourtesy(text: string) {
  let value = text.trim()
  const strip = (pattern: RegExp, replacement = '') => {
    const match = pattern.exec(fold(value))
    if (match && match[0].length < value.length) value = (replacement + value.slice(match.index + match[0].length)).trim()
  }
  strip(/^[¿¡\s]*(?:(?:hey|oye|hola|ok|vale|eh|bueno)[\s,]+)*(?:lumi|lumy)[\s,.:!]+/)
  strip(/^[¿¡\s]*(?:(?:oye|vale|bueno|eh|pues|por favor)[\s,]+)+/)
  strip(/^[¿¡\s]*(?:(?:me )?(?:puedes|podrias)|quiero que me|necesito que me) (?:recordar(?:me)?|recuerdes) /, 'recuérdame ')
  strip(/^[¿¡\s]*(?:(?:me )?(?:puedes|podrias)|quiero que(?: me)?|necesito que(?: me)?) (?:avisar(?:me)?|avises) /, 'avísame ')
  strip(/^[¿¡\s]*(?:(?:me )?(?:puedes|podrias)|quiero|quiero que(?: me)?) (?:poner(?:me)?|pongas) /, 'pon ')
  strip(/^[¿¡\s]*(?:(?:me )?(?:puedes|podrias)|quiero|quiero que(?: me)?) (?:apuntar(?:me)?|apuntes) /, 'apunta ')
  strip(/^[¿¡\s]*(?:(?:me )?(?:puedes|podrias)) (?:decir(?:me)?) /)
  strip(/^[¿¡\s]*me (?:recuerdas|avisas) /, 'recuérdame ')
  strip(/^dime (?=que |cuando |cuanto |si )/)
  const polite = /[\s,]+(?:por favor|gracias|porfa)[\s.!?]*$/.exec(fold(value))
  if (polite) value = value.slice(0, polite.index)
  if (/^(?:recuerdame|avisame|pon|apunta) /.test(fold(value))) value = value.replace(/[\s?!]+$/, '')
  return value
}

/** Frases que el intérprete general entendería mal: se traducen antes de preguntarle. */
export function rewriteBeforeInterpreting(text: string): string {
  const plain = plainText(text)
  const done = /^(?:marca|pon) (?:como (?:hecha|completada|terminada) )?(?:la )?(?:tarea )?(?:de )?(.+?)(?: como (?:hech[ao]|completad[ao]|terminad[ao]))$/.exec(plain) ?? /^(?:marca|pon) como (?:hech[ao]|completad[ao]|terminad[ao]) (?:la )?(?:tarea )?(?:de )?(.+)$/.exec(plain) ?? /^ya he (?:hecho|terminado|completado) (?:la )?(?:tarea )?(?:de )?(.+)$/.exec(plain)
  if (done) return `completa la tarea ${done[1]}`
  // «Agenda» también es un verbo: con hora, es una cita nueva.
  if (/^agenda(?:me)? /.test(plain) && TIME_PATTERN.test(plain)) return text.replace(/^\S+/, 'apunta')
  if (/\bfinde\b/.test(plain)) return plain.replace(/\bfinde\b/, 'fin de semana')
  return text
}

/** Se consulta solo cuando el intérprete general no ha reconocido la frase. */
export function interpretEverydayPhrase(request: AssistantRequest): EverydayResult | null {
  if (!request.locale.startsWith('es') || request.timeClarification) return null
  const tx = (key: TranslationKey) => txFor('es', key)
  const text = request.text.trim().normalize('NFC')
  const folded = fold(text)
  const plain = plainText(text)
  const now = localNow(request)

  if (/^(?:buenos dias|como se presenta el dia|que tal el dia|que me espera hoy)$/.test(plain)) return { text: 'resumen de hoy' }
  if (/^(?:hola|buenas|buenas tardes|buenas noches|gracias|muchas gracias|que (?:puedes|sabes) hacer|para que sirves|que puedo (?:pedirte|decirte|preguntarte))(?: lumi)?$/.test(plain)) return { command: { type: 'get_local_help', args: { topic: plain } }, explanation: tx('Buscar instrucciones incluidas en la aplicación.') }

  // Temporizadores: «avísame en diez minutos», «recuérdame en media hora que apague el horno».
  const countdown = new RegExp(`^(?:avisame|recuerdame|despiertame|llamame)(?: que| de)?(?: (.+?))? (?:en|dentro de) (${DURATION})(?: (?:que|de que|para|de) (.+))?$`).exec(folded.replace(/[.!?]+$/, ''))
  if (countdown) {
    const label = countdown[3] ?? countdown[1]
    const start = label ? folded.lastIndexOf(label) : -1
    return { text: `temporizador de ${countdown[2]}`, ...(label ? { timerLabel: tidyTitle(text.slice(start, start + label.length)).slice(0, 120) } : {}) }
  }
  const quickTimer = new RegExp(`^(?:(?:pon(?:me)?|inicia|empieza|haz)(?: una)? )?(?:cuenta atras (?:de|para) |cronometra )?(${DURATION})$`).exec(plain)
  if (quickTimer) return { text: `temporizador de ${quickTimer[1]}` }
  if (/^cuanto (?:tiempo )?(?:(?:me|le) )?(?:queda|falta)(?: (?:al?|del?|para)\b.*)?$/.test(plain) && !/\b(?:navidad|cumpleanos|evento|cita)\b/.test(plain)) return { text: '¿cuánto le queda al temporizador?' }

  const wake = /^(?:despiertame|levantame) (.+)$/.exec(plain)
  if (wake) {
    if (new RegExp(`\\b(?:hoy|pasado manana|el (?:${WEEKDAYS.join('|')}))\\b|(?<!la )\\bmanana\\b`).test(wake[1])) throw new InvalidAssistantCommandError(tx('Las alarmas se repiten cada semana y no puedo ponerlas para un solo día. Prueba con «Pon una alarma a las 7 de lunes a viernes».'))
    return { text: `pon una alarma ${wake[1]}` }
  }

  // El tiempo dicho sin nombrarlo.
  if (/^(?:tengo|hay) que (?:coger|llevar).* (?:paraguas|abrigo)\b/.test(plain) || !/^(?:recuerdame|avisame|apunta|anota|anade|crea|pon|tengo que|toma)\b/.test(plain) && /\b(?:paraguas|llueve|lluvia|nevar|nieva|(?:hace|hara) (?:mucho |mas )?(?:frio|calor|sol|viento|bueno|malo)|abrigo|abrigarme|grados)\b/.test(plain)) {
    return { text: `¿va a llover ${/\bpasado manana\b/.test(plain) ? 'pasado mañana' : new RegExp(`\\b(${WEEKDAYS.join('|')})\\b`).exec(plain)?.[0] ?? (/(?<!la |esta )\bmanana\b/.test(plain) ? 'mañana' : /\b(?:hoy|hara|va a|esta tarde|esta noche)\b/.test(plain) ? 'hoy' : 'ahora')}?` }
  }

  const agenda = /^(?:recuerdame |dime )?(?:que (?:mas )?(?:hay|tengo|tenemos|toca|planes (?:tengo|hay))|que tengo (?:planeado|apuntado|programado)|(?:tengo|tenemos) (?:algo|algun plan|planes|cosas|alguna cita|algun evento)|hay (?:algo|algun plan|planes)|estoy libre|tengo libre)(?: (?:que hacer|apuntado|previsto|planeado|pendiente))?(?: (?:para|en))?(?: (.+))?$/.exec(plain)
  if (agenda) {
    if (/^que tengo pendiente$/.test(plain) || /pendiente/.test(plain) && !agenda[1]) return { text: '¿qué tareas tengo pendientes?' }
    const day = agenda[1] ?? 'hoy'
    if (new RegExp(`^(?:hoy|esta (?:tarde|noche))$`).test(day)) return { text: '¿qué tengo hoy?' }
    if (/^(?:esta semana|la semana que viene|la proxima semana|este mes|el mes que viene)$/.test(day)) return { text: `agenda de ${day}` }
    if (new RegExp(`^(?:el |este |la )?(?:dia )?(?:${SPOKEN_DAY_PATTERN}|(?:proximo )?fin de semana(?: que viene)?)(?: por la (?:manana|tarde|noche))?$`).test(day)) return { text: `agenda del ${day.replace(/^(?:el|este|la) /, '').replace(/^dia /, '').replace(/ por la (?:manana|tarde|noche)$/, '')}` }
  }
  if (/^(?:que me (?:queda|falta) por hacer|que tengo que hacer|cosas pendientes|pendientes)$/.test(plain)) return { text: '¿qué tareas tengo pendientes?' }

  const find = /^(?:cuando|a que hora|que dia) (?:es|era|tengo|tenemos|cae|toca|hay|empieza)(?: (?:el|la|lo|los|las|mi|un|una|al))?(?: (?:cita|evento|tarea)(?: (?:de|del|con)(?: (?:el|la))?)?)? (.+)$/.exec(plain)
  if (find && !new RegExp(`^(?:${SPOKEN_DAY_PATTERN})$`).test(find[1])) return { command: { type: 'find_calendar', args: { query: find[1].replace(/ (?:hoy|manana)$/, '') } }, explanation: tx('Buscar la próxima vez que aparece en la agenda.') }

  const noteText = /^(?:toma nota|tomar nota|apunta en (?:una|mis) notas?)(?: de)?(?: que)?[\s:,]+/.exec(folded)
  const saveNote = (content: string): EverydayResult => ({ command: { type: 'create_note', args: { title: content.slice(0, 60), content, reminderAt: null } }, explanation: tx('Preparar una nota nueva. Revisa sus datos antes de confirmar.') })
  if (noteText && text.length > noteText[0].length) return saveNote(text.slice(noteText[0].length).trim())

  const reminder = /^(?:recuerdame|avisame|(?:pon(?:me)?|crea(?:me)?|anade|apunta) un (?:recordatorio|aviso)|que no se me olvide|no me dejes olvidar)[\s:,]+/.exec(folded)
  const task = /^(?:(?:crea|anade|agrega|apunta(?:me)?|pon(?:me)?|anota) (?:una |la )?(?:nueva )?tarea|nueva tarea|tengo que|hay que|tenemos que)[\s:,]+/.exec(folded)
  const jot = /^(?:apunta(?:me|lo)?|anota(?:me)?|anade|agrega|agenda(?:me)?|programa(?:me)?|pon(?:me)?|crea(?:me)?|mete)(?: (?:en el|al|en la|a la) (?:calendario|agenda))?(?: que)?[\s:,]+/.exec(folded)
  const have = /\b(?:tengo|tenemos|hay) (?!algo\b|algun|planes\b|libre\b)/.test(folded) && !/^[¿\s]*(?:que|cuando|cuanto|cual|donde|como|a que|si)\b/.test(folded) && !text.includes('?')
  const prefix = reminder ?? task ?? jot
  if (!prefix && !have) return null
  // Alarmas, listas, notas y cumpleaños tienen su propia gramática y sus propios errores.
  if (!reminder && /\b(?:alarmas?|temporizador(?:es)?|cumpleanos|listas?|notas?)\b/.test(folded)) return null

  const body = prefix ? text.slice(prefix[0].length) : text
  const when = extractWhen(prefix ? body : body.replace(/\b(?:tengo|tenemos|hay)\s+/i, ''), now.today)
  if (when.invalidDate) throw new InvalidAssistantCommandError(tx('Esa fecha no es válida. Comprueba el día, mes y año.'))
  if (TIME_PATTERN.test(fold(when.rest)) || DATE_PATTERN.test(fold(when.rest))) throw new InvalidAssistantCommandError(tx('He encontrado más de un día u hora. Repite la petición indicando solo uno.'))
  const obligation = /\b(?:tengo|tenemos|hay) que\s/.test(folded)
  let title = tidyTitle(when.rest.replace(/^(?:un |una |el |la )?(?:evento|cita)(?: (?:de|para))?(?=[\s:,])\s*:?\s*(?=\S)(?!con\b)/i, '')).replace(/^una? (?=cita\b|reunion\b|reunión\b|comida\b|cena\b)/i, '')
  if (!title && reminder && when.time) title = tx('Aviso')
  if (!title) throw new InvalidAssistantCommandError(tx('Indica también qué quieres apuntar o recordar. Por ejemplo: «Recuérdame mañana a las 10 llamar al banco».'))
  const isAction = Boolean(reminder || task || obligation) || ACTION_VERB.test(fold(title))

  // Sin día ni hora no hay nada que poner en la agenda: es una nota.
  if (!reminder && !task && !obligation && !when.time && (!when.date || /\sque[\s:,]+$/.test(prefix?.[0] ?? '') && !isAction)) {
    if (!/^(?:apunta|anota)/.test(folded)) return null
    return saveNote(body.trim())
  }
  // Un número suelto junto a la hora suele ser una hora mal transcrita.
  if (when.time && !isAction && /^(?:a |y )?\d/.test(title)) return null
  if (title.length > 120) throw new InvalidAssistantCommandError(tx('El título es demasiado largo. Usa como mucho 120 caracteres.'))

  const date = when.date ?? now.today
  if (isAction && !reminder && !when.time) return { command: { type: 'create_task', args: { title, date, timeZone: request.timeZone } }, explanation: tx('Preparar una tarea en el calendario local. Revisa sus datos antes de confirmar.') }
  const context: AssistantTimeContext = { title, date, timeZone: request.timeZone, ...(isAction ? {} : { event: true }), ...(when.date ? {} : { nextIfPast: true }) }
  if (!when.time) throw new AssistantTimeRequired(tx('¿A qué hora? Indica también si es por la mañana o por la tarde, o di cancelar.'), context)
  const time = resolveTime(when.end?.half && !when.time.half ? { ...when, half: when.end.half } : when, date, now)
  if (!time && when.end && !isAction) throw new InvalidAssistantCommandError(tx('Indica si las horas son de la mañana o de la tarde, o usa el formato de 24 horas.'))
  if (!time) throw new AssistantTimeRequired(tx('¿Por la mañana o por la tarde? También puedes indicar la hora en formato de 24 horas.'), { ...context, hour: when.time.hour, minute: when.time.minute })
  const end = when.end && !isAction ? resolveTime({ ...when, time: when.end, half: when.end.half ?? when.time.half ?? when.half }, date, now) : null
  if (when.end && !isAction && (!end || end <= time)) throw new InvalidAssistantCommandError(tx(end ? 'El fin del evento debe ser posterior al inicio.' : 'Indica si las horas son de la mañana o de la tarde, o usa el formato de 24 horas.'))
  return timedProposal(nextIfPast(context, time, request), time, request, end ?? undefined)
}

/** «A las 10 de la noche», dicho sin día a las 11, es mañana. */
export function nextIfPast(context: AssistantTimeContext, time: string, request: AssistantRequest): AssistantTimeContext {
  const now = localNow(request)
  return context.nextIfPast && context.date === now.today && time <= now.time ? { ...context, date: addDaysToDateKey(context.date, 1) } : context
}

