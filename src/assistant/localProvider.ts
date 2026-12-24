import { interpretTaskReminder } from './taskReminder'
import { expandSpokenDuration, parseSpokenDays, parseSpokenTime, plainText, spokenCalendarTargets, spokenHourIn24h, SPOKEN_TIME_PATTERN } from './spokenText'
import { InvalidAssistantCommandError, type AssistantProposal, type AssistantRequest } from './contracts'
import { interpretChangePhrase } from './changePhrases'
import { interpretEverydayPhrase, rewriteBeforeInterpreting, withoutCourtesy } from './everydayPhrases'
import type { AssistantProvider } from './provider'
import { txFor } from '../i18n'
import type { TranslationKey } from '../i18n/translations'
import { addDaysToDateKey } from '../calendarRecurrence'

const NUMBER_WORDS: Record<string, number> = {
  un: 1,
  uno: 1,
  una: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veintiuno: 21,
  veintiuna: 21,
  veintidos: 22,
  veintitres: 23,
  veinticuatro: 24,
  veinticinco: 25,
  veintiseis: 26,
  veintisiete: 27,
  veintiocho: 28,
  veintinueve: 29,
  treinta: 30,
  cuarenta: 40,
  cuarentaicinco: 45,
  cincuenta: 50,
  sesenta: 60,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fortyfive: 45,
  sixty: 60,
}

const WEEKDAYS: Record<string, number> = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6, sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 }
const MONTHS: Record<string, number> = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 }

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').replace(/\s+([?.!])/g, '$1').trim()

const dateInTimeZone = (now: string, timeZone: string) => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(now))
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

const addLocalDays = (date: string, days: number) => {
  const value = new Date(`${date}T12:00:00`)
  value.setDate(value.getDate() + days)
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
}

const WEEKDAY_NAMES = 'lunes|martes|miercoles|jueves|viernes|sabado|domingo'
const MONTH_NAMES = Object.keys(MONTHS).join('|')

/** Formas habituales de preguntar por la agenda, reducidas a las que ya se interpretan. */
const normalizeAgendaQuestion = (text: string) => text
  .replace(/\bque tengo (?:que hacer |pendiente )?(?:para )?(?=(?:hoy|manana|pasado manana|este|esta|el|la|los)\b)/, 'que tengo ')
  .replace(new RegExp(`\\bque tengo este (?=(?:${WEEKDAY_NAMES})\\b)`), 'que tengo el ')
  .replace(/\bque tengo esta (?:tarde|noche)\b/, 'que tengo hoy')

const proposal = (command: unknown, explanation: string): AssistantProposal => ({ command, explanation })

function readNumber(value: string | undefined) {
  if (!value) return null
  const numeric = Number(value)
  if (Number.isFinite(numeric)) return numeric
  const word = normalize(value)
  if (NUMBER_WORDS[word] !== undefined) return NUMBER_WORDS[word]
  const parts = word.split(/\s+(?:y|and)\s+/)
  if (parts.length === 2 && NUMBER_WORDS[parts[0]] >= 20 && NUMBER_WORDS[parts[1]] >= 1 && NUMBER_WORDS[parts[1]] <= 9) return NUMBER_WORDS[parts[0]] + NUMBER_WORDS[parts[1]]
  return null
}

/** Intérprete local deliberadamente acotado; nunca ejecuta acciones. */
export class LocalAssistantProvider implements AssistantProvider {
  readonly id = 'local-safe'

  async interpret(original: AssistantRequest): Promise<AssistantProposal> {
    const request = original.locale.startsWith('es') ? { ...original, text: rewriteBeforeInterpreting(withoutCourtesy(original.text)) } : original
    const change = interpretChangePhrase(request)
    if (change) return change
    try {
      return await this.interpretKnownPhrase(request)
    } catch (error) {
      if (!(error instanceof InvalidAssistantCommandError)) throw error
      const everyday = interpretEverydayPhrase(request)
      if (!everyday) throw error
      if (!('text' in everyday)) return everyday
      const result = await this.interpretKnownPhrase({ ...request, text: everyday.text })
      if (!everyday.timerLabel) return result
      const command = result.command as { type: string; args: object }
      return { ...result, command: { ...command, args: { ...command.args, label: everyday.timerLabel } } }
    }
  }

  private async interpretKnownPhrase(request: AssistantRequest): Promise<AssistantProposal> {
    const tx = (key: TranslationKey) => txFor(request.locale.startsWith('en') ? 'en' : 'es', key)
    const text = normalizeAgendaQuestion(normalize(request.text))
    const today = dateInTimeZone(request.now, request.timeZone)
    const tomorrow = addLocalDays(today, 1)

    const taskSearch = request.text.trim().match(/^(?:busca|buscar|encuentra|find|search for)\s+(?:(?:una|la|las|mis|a|the|my)\s+)?(?:tareas|tarea|tasks|task)\s+(?:(?:llamada|con titulo|titulada|called|named)\s+)?(.+?)\s*[?.!¿¡]*$/i)
    if (taskSearch) {
      const query = taskSearch[1].trim()
      if (query.length > 120) throw new InvalidAssistantCommandError(tx('Indica el título de la tarea que quieres buscar.'))
      return proposal({ type: 'search_tasks', args: { query } }, tx('Buscar tareas por título.'))
    }

    if (/^[¿¡]?(?:(?:sabes|recuerdas|te acuerdas de|dime|do you know|tell me) )?(?:como me llamo(?: yo)?|cual es mi nombre|mi nombre|quien soy(?: yo)?|what(?:'s|’s| is) my name|what my name is|my name|who am i|who i am)\s*[?.!]*$/.test(text)) {
      return proposal({ type: 'get_user_name', args: {} }, tx('Consultar tu nombre.'))
    }

    if (/\b(?:que hora es|dime la hora|what time is it|what is the time)\b/.test(text)) {
      return proposal({ type: 'get_current_datetime', args: { part: 'time' } }, tx('Consultar la hora del dispositivo.'))
    }
    if (/\b(?:que dia es hoy|que fecha es hoy|que (?:dia|fecha) es(?! (?:manana|pasado|el|la|los|las|mi))|what day is it|what is the date|what date is it)\b/.test(text)) {
      return proposal({ type: 'get_current_datetime', args: { part: 'date' } }, tx('Consultar la fecha del dispositivo.'))
    }

    if (/\b(?:que tengo|agenda|calendario|eventos|tareas)\b.*\besta manana\b/.test(text)) {
      throw new InvalidAssistantCommandError(tx('Para consultar la agenda, indica hoy o mañana.'))
    }

    if (/\b(?:proxima cita|proximo evento|next appointment)\b/.test(text)) return proposal({ type: 'find_calendar', args: { query: '*' } }, tx('Buscar la próxima vez que aparece en la agenda.'))

    const noteRead = request.text.trim().match(/^(?:lee|l[eé]eme|leer|read)\s+(?:(?:una|la|a|the)\s+)?(?:nota|note)\s+(?:(?:sobre|de|del|con|llamada|about|called)\s+)?(.+?)\s*[?.!¿¡]*$/i)
    if (noteRead) {
      const query = noteRead[1].trim()
      if (query.length > 200) throw new InvalidAssistantCommandError(tx('Indica qué quieres buscar en tus notas.'))
      return proposal({ type: 'read_note', args: { query } }, tx('Leer una nota guardada localmente.'))
    }

    const noteSearch = request.text.trim().match(/^(?:busca|busco|buscar|encuentra|find|search for)\s+(?:(?:una|la|mis|a|the|my)\s+)?(?:nota|notas|note|notes)\s+(?:(?:donde\s+(?:apunt[eé]|escrib[ií]|guard[eé])|que\s+(?:contenga|contiene|diga|incluya)|sobre|de|del|con|acerca de|about|containing|called)\s+)?(.+?)\s*[?.!¿¡]*$/i)
    if (noteSearch) {
      const query = noteSearch[1].trim()
      if (query.length > 200) throw new InvalidAssistantCommandError(tx('Indica qué quieres buscar en tus notas.'))
      return proposal({ type: 'search_notes', args: { query, limit: 5 } }, tx('Buscar en las notas guardadas localmente.'))
    }

    const renameNote = request.text.trim().match(/^(?:cambia el nombre de|renombra) la nota (?:de )?(.+?) (?:a|por) (.+)$/i)
    if (renameNote) return proposal({ type: 'request_note_rename', args: { title: renameNote[1].trim(), newTitle: renameNote[2].trim() } }, tx('Revisa el cambio antes de confirmarlo.'))
    const renameEvent = request.text.trim().match(/^(?:cambia el nombre de|renombra) el evento (?:de )?(.+?) (?:a|por) (.+)$/i)
    const renameTask = request.text.trim().match(/^(?:cambia el nombre de|renombra) la tarea (?:de )?(.+?) (?:a|por) (.+)$/i)
    const completeTask = request.text.trim().match(/^(?:completa|termina|marca como completada) la tarea (?:de )?(.+)$/i)
    if (renameEvent || renameTask || completeTask) {
      const rawTitle = (renameEvent?.[1] ?? renameTask?.[1] ?? completeTask![1]).trim()
      const dateSuffix = /\s+(?:del|para) (hoy|mañana|manana|pasado mañana|pasado manana|\d{4}-\d{2}-\d{2})$/i.exec(rawTitle)
      const day = dateSuffix ? normalize(dateSuffix[1]) : null
      const date = day === 'hoy' ? today : day === 'manana' ? tomorrow : day === 'pasado manana' ? addLocalDays(today, 2) : day ?? undefined
      return proposal({ type: renameEvent ? 'request_event_change' : 'request_task_change', args: { title: dateSuffix ? rawTitle.slice(0, dateSuffix.index).trim() : rawTitle, action: renameEvent || renameTask ? 'rename' : 'complete', newTitle: (renameEvent?.[2] ?? renameTask?.[2])?.trim() ?? '', ...(date ? { date } : {}) } }, tx('Revisa el cambio antes de confirmarlo.'))
    }

    const reminder = interpretTaskReminder(request)
    if (reminder) return reminder

    // La intención de escritura debe resolverse antes de las consultas al calendario.
    const utterance = request.text.trim().replace(/\s+/g, ' ')
      .replace(/^(añade|anade|agrega|apunta) el calendario\b/i, '$1 al calendario')
      .replace(/^(añade|anade|agrega|apunta) en el calendario\b/i, '$1 al calendario')
      .replace(/^(?:que era|queda) un evento\b/i, 'crea un evento')
      .replace(/^(crea un evento para [^ ]+) de de /i, '$1 de ')
      .replace(/^crea (añade|anade) /i, '$1 ')
    const relativeDate = (value: string) => {
      const day = normalize(value)
      return day === 'hoy' || day === 'today' ? today : day === 'manana' || day === 'tomorrow' ? tomorrow : day === 'pasado manana' || day === 'the day after tomorrow' ? addLocalDays(today, 2) : day
    }
    // Un cumpleaños explícito es anual; una obligación explícita es una tarea.
    const birthday = utterance.match(/^(?:(?:añade|anade|apunta|crea|agrega) (?:al calendario )?(?:que )?)?(hoy|mañana|manana|pasado mañana|pasado manana|\d{4}-\d{2}-\d{2}) (?:es )?(?:el )?cumpleaños de (.+)$/i)
    if (birthday) return proposal({ type: 'create_birthday', args: { title: `Cumpleaños de ${birthday[2].trim()}`, date: relativeDate(birthday[1]), timeZone: request.timeZone } }, tx('Preparar un cumpleaños local. Revisa sus datos antes de confirmar.'))
    const birthdayReverse = utterance.match(/^(?:añade|anade|apunta|crea|agrega) (?:al calendario )?(?:el )?cumpleaños de (.+?) (?:para|el) (hoy|mañana|manana|pasado mañana|pasado manana|\d{4}-\d{2}-\d{2})$/i)
    if (birthdayReverse) return proposal({ type: 'create_birthday', args: { title: `Cumpleaños de ${birthdayReverse[1].trim()}`, date: relativeDate(birthdayReverse[2]), timeZone: request.timeZone } }, tx('Preparar un cumpleaños local. Revisa sus datos antes de confirmar.'))
    if (/^(?:añade|anade|apunta|crea|agrega)\b/i.test(utterance) && /\bcumpleaños\b/i.test(utterance)) throw new InvalidAssistantCommandError(tx('Indica la fecha del cumpleaños y de quién es.'))
    const contextualTask = utterance.match(/^(?:añade|anade|apunta|crea|agrega) (?:al calendario )?que (hoy|mañana|manana|pasado mañana|pasado manana|\d{4}-\d{2}-\d{2}) tengo que (.+)$/i)
    if (contextualTask && /\b(?:a las?|con aviso|recordatorio)\b/i.test(contextualTask[2])) throw new InvalidAssistantCommandError(tx('Para una tarea con hora, usa «Recuérdame» e indica el día y la hora.'))
    if (contextualTask) return proposal({ type: 'create_task', args: { title: contextualTask[2].trim(), date: relativeDate(contextualTask[1]), timeZone: request.timeZone } }, tx('Preparar una tarea en el calendario local. Revisa sus datos antes de confirmar.'))
    const calendarWritePrefix = /^(?:añade|anade|agrega|apunta) (?:(?:al|a) calendario\b|que\b)/i
    const calendarWrite = utterance.match(/^(?:añade|anade|agrega|apunta) (?:(?:al|a) calendario )?que (hoy|mañana|manana|pasado mañana|pasado manana|\d{4}-\d{2}-\d{2}) tengo (.+?) (?:de|desde) (.+)$/i)
    const calendarTimeFirst = utterance.match(/^(?:añade|anade|agrega|apunta) (?:(?:al|a) calendario )?(?:un evento (?:de )?)?que (hoy|mañana|manana|pasado mañana|pasado manana|\d{4}-\d{2}-\d{2}) (?:de|desde) (.+?) (?:hay|tengo) (.+)$/i)
    if (calendarWritePrefix.test(utterance) && !calendarWrite && !calendarTimeFirst) {
      throw new InvalidAssistantCommandError(tx('Indica fecha, hora de inicio y fin en formato de 24 horas y título. Ejemplo: «Crea un evento para mañana de 19:00 a 20:00: Fútbol».'))
    }
    const eventInput = calendarWrite ? `crea un evento para ${calendarWrite[1]} de ${calendarWrite[3]}: ${calendarWrite[2]}` : calendarTimeFirst ? `crea un evento para ${calendarTimeFirst[1]} de ${calendarTimeFirst[2]}: ${calendarTimeFirst[3]}` : utterance

    // Comprensión acotada de horas dictadas; una hora ambigua nunca se adivina.
    if (/^(?:(?:crea|añade|anade) un evento|(?:create|add) an event)\b/i.test(eventInput)) {
      const input = eventInput
      const dateMatch = input.match(/^(?:(?:crea|añade|anade) un evento para (hoy|mañana|manana|pasado mañana|pasado manana|\d{4}-\d{2}-\d{2})|(?:create|add) an event for (today|tomorrow|the day after tomorrow|\d{4}-\d{2}-\d{2}))\s+(?:de|desde|from)\s+(.+)$/i)
      const timePattern = '(\\d{1,2}:\\d{2}|\\d{1,2}|[a-záéíóúñ]+)'
      const periodPattern = '(?:\\s+(am|pm|de la mañana|de la manana|de la tarde|de la noche))?'
      const times = dateMatch?.[3].match(new RegExp(`^${timePattern}${periodPattern}\\s+(?:a|hasta|to)\\s+${timePattern}${periodPattern}(?:\\s*:\\s*|\\s+)(.+)$`, 'i'))
      if (!dateMatch || !times || /^\d/.test(times[5].trim())) throw new InvalidAssistantCommandError(tx('Indica fecha, hora de inicio y fin en formato de 24 horas y título. Ejemplo: «Crea un evento para mañana de 19:00 a 20:00: Fútbol».'))
      const parseTime = (value: string, period: string | undefined) => {
        const parts = value.split(':')
        let hour = readNumber(parts[0])
        const minute = Number(parts[1] ?? 0)
        if (hour === null || !Number.isInteger(hour) || hour < 0 || hour > 23 || minute > 59) return null
        const half = period ? normalize(period) : ''
        if (half) {
          if (hour < 1 || hour > 12) return null
          if (half === 'pm' || half === 'de la tarde') hour = hour % 12 + 12
          else if (half === 'de la noche') hour = hour === 12 ? 0 : hour <= 5 ? hour : hour + 12
          else hour %= 12
        } else if (hour >= 1 && hour <= 12 && !value.includes(':') && !value.startsWith('0')) return null
        return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
      }
      let startTime = parseTime(times[1], times[2] ?? times[4])
      const endTime = parseTime(times[3], times[4] ?? times[2])
      if (!startTime || !endTime) throw new InvalidAssistantCommandError(tx('Indica si las horas son de la mañana o de la tarde, o usa el formato de 24 horas.'))
      // «De 11 a 1 de la tarde» empieza por la mañana.
      if (startTime >= endTime && !times[2] && times[4]) startTime = parseTime(times[1], 'de la manana') ?? startTime
      if (startTime >= endTime) throw new InvalidAssistantCommandError(tx('El fin del evento debe ser posterior al inicio.'))
      const day = normalize(dateMatch[1] ?? dateMatch[2])
      const date = day === 'hoy' || day === 'today' ? today : day === 'manana' || day === 'tomorrow' ? tomorrow : day === 'pasado manana' || day === 'the day after tomorrow' ? addLocalDays(today, 2) : day
      // «…: dentista, y guárdalo en Google» indica el destino, no forma parte del título.
      const destination = /[\s,;.]+(?:y |and )?(?:gu[aá]rdalo|s[uú]belo|ponlo|ap[uú]ntalo|sincron[ií]zalo|save it|add it)(?: tambi[eé]n| also)? (?:en|a|con|in|to|on) (.+?)[.!]*$/i.exec(times[5])
      const sendTo = destination ? spokenCalendarTargets(destination[1]) : null
      const title = destination && sendTo ? times[5].slice(0, destination.index).trim() : times[5].trim()
      return proposal({ type: 'create_event', args: { title, date, timeZone: request.timeZone, startTime, endTime, ...(sendTo ? { sendTo } : {}) } }, tx('Preparar un evento en el calendario local. Revisa sus datos antes de confirmar.'))
    }

    // Formato acotado para no inventar fechas ni interpretar el título como una orden.
    const taskPrefix = /^(?:(?:crea|añade|anade|apunta) una tarea|(?:create|add) a task)\b/i
    if (taskPrefix.test(request.text.trim())) {
      const task = request.text.trim().match(/^(?:(?:crea|añade|anade|apunta) una tarea para (hoy|mañana|manana|pasado mañana|pasado manana|\d{4}-\d{2}-\d{2})|(?:create|add) a task for (today|tomorrow|the day after tomorrow|\d{4}-\d{2}-\d{2}))(?:\s*:\s*|\s+)(.+)$/i)
      if (!task) throw new InvalidAssistantCommandError(tx('Indica la fecha y el título. Ejemplo: «Crea una tarea para mañana: comprar pilas».'))
      const day = normalize(task[1] ?? task[2])
      const date = day === 'hoy' || day === 'today' ? today : day === 'manana' || day === 'tomorrow' ? tomorrow : day === 'pasado manana' || day === 'the day after tomorrow' ? addLocalDays(today, 2) : day
      // Una tarea con hora necesita aviso; la hora no debe acabar dentro del título.
      const taskTitle = task[3].trim().replace(/\s+/g, ' ')
      const plainTitle = normalize(taskTitle)
      const leadingTime = new RegExp(`^a las? ${SPOKEN_TIME_PATTERN}(?=\\s*:|\\s)`).exec(plainTitle)
      if (task[1] && plainTitle.length === taskTitle.length && (leadingTime || new RegExp(` a las? ${SPOKEN_TIME_PATTERN}$`).test(plainTitle))) {
        const time = leadingTime ? taskTitle.slice(0, leadingTime[0].length) : ''
        const title = leadingTime ? taskTitle.slice(time.length).replace(/^\s*:?\s*/, '') : taskTitle
        const timed = interpretTaskReminder({ ...request, timeClarification: undefined, text: `recuérdame ${date} ${time ? `${time} ` : ''}que ${title}` })
        if (timed) return timed
      }
      return proposal({ type: 'create_task', args: { title: task[3].trim(), date, timeZone: request.timeZone } }, tx('Preparar una tarea en el calendario local. Revisa sus datos antes de confirmar.'))
    }

    const notePrefix = /^(?:(?:guarda|crea|apunta)(?: una)? nota(?: que diga)?|(?:save|create|write)(?: a)? note(?: saying)?)\s*:?\s*/i
    if (notePrefix.test(request.text.trim())) {
      const noteText = request.text.trim().replace(notePrefix, '').trim()
      if (!noteText) throw new InvalidAssistantCommandError(tx('Indica qué contenido debe tener la nota.'))
      const dictated = noteText.match(/^(?:que\s+)?se\s+va\s+a\s+llamar\s+(?:eh\s+)?(.+?)\s+y\s+va\s+a\s+tener\s+(?:eh\s+)?(?:(?:de\s+)?contenido\s*:?\s*)?(?:eh\s+)?(.+)$/i)
      const structured = noteText.match(/^(?:(?:de\s+)?que\s+se\s+llame|que\s+se\s+llama|llamada|(?:(?:con\s+)?(?:el\s+)?)?(?:t[ií]tulo|titulada|title|titled))\s*:?\s*(.*?)\s*(?:[,;]\s*|\s+(?:y\s+)?)(?:(?:con\s+)?(?:el\s+)?)?(?:contenido(?:\s+(?:es|sea))?|que\s+(?:diga|contenga)|content(?:\s+is)?|saying)\s*:?\s*([\s\S]*)$/i)
      const hasTitleMarker = /^(?:(?:que\s+)?se\s+va\s+a\s+llamar|(?:de\s+)?que\s+se\s+llam[ae]|llamada|(?:(?:con\s+)?(?:el\s+)?)?(?:t[ií]tulo|titulada|title|titled))\b/i.test(noteText)
      if (hasTitleMarker && !(dictated && dictated[1].trim() && dictated[2].trim()) && !(structured && structured[1].trim() && structured[2].trim())) {
        throw new InvalidAssistantCommandError(tx('Indica el título y el contenido. Por ejemplo: «Crea una nota: título Compra, contenido leche y pan».'))
      }
      const fields = dictated ?? structured
      const title = fields ? fields[1].trim() : noteText.slice(0, 60)
      const content = fields ? fields[2].trim() : noteText
      return proposal(
        { type: 'create_note', args: { title, content, reminderAt: null } },
        tx('Preparar una nota nueva. Revisa sus datos antes de confirmar.'),
      )
    }

    if (/^(?:quita|quitar|quitame|apaga|apagar|borra|borrar|elimina|eliminar|cancela|cancelar|desactiva|desactivar|activa|cambia|cambiar|modifica|turn off|delete|remove|cancel)\b.*\b(?:alarmas?|alarms?)\b/.test(text)) throw new InvalidAssistantCommandError(tx('Solo puedo cambiar una alarma cada vez, indicando su hora. También puedes hacerlo en Reloj.'))

    const alarmQuery = /\b(?:mis alarmas|(?:que|cuales|cuantas)\s+(?:son\s+)?(?:mis\s+)?alarmas?|tengo\s+(?:alguna\s+)?alarmas?|my alarms|(?:what|which|how many)\s+(?:are\s+)?(?:my\s+)?alarms?|do i have (?:any )?alarms?)\b/.test(text)
    const timerQuery = /\b(?:mis temporizadores|(?:que|cuales|cuantos)\s+(?:son\s+)?(?:mis\s+)?temporizadores?|tengo\s+(?:algun\s+)?temporizadores?|cuanto (?:tiempo )?(?:(?:me|le) )?queda.*temporizador|(?:que|cuales)\s+alarmas?\s+y\s+(?:mis\s+)?temporizadores?|my timers|(?:what|which|how many)\s+(?:are\s+)?(?:my\s+)?timers?|do i have (?:any )?timers?|how much time.*timer)\b/.test(text)
    if (alarmQuery || timerQuery) {
      return proposal({ type: 'get_clock_status', args: { include: alarmQuery && timerQuery ? 'both' : alarmQuery ? 'alarms' : 'timers' } }, tx('Consultar las alarmas y los temporizadores de esta tablet.'))
    }

    if ((text.includes('resumen') || text.includes('que tengo hoy') || text.includes('summary') || text.includes('what do i have today')) && !/semana|\bweek\b/.test(text)) {
      return proposal({ type: 'get_daily_summary', args: { date: today } }, tx('Preparar el resumen con datos guardados en esta tablet.'))
    }

    const timerPrefix = /(?:temporizador(?:\s+(?:de|para))?|timer(?:\s+for)?)\s+/.exec(text)
    if (timerPrefix) {
      let remaining = expandSpokenDuration(text.slice(timerPrefix.index + timerPrefix[0].length))
      let durationSeconds = 0
      let found = false
      const units = new Set<number>()
      while (true) {
        const part = /^(\d+|[a-z]+(?:\s+(?:y|and)\s+[a-z]+)?)\s*(segundos?|minutos?|horas?|seconds?|minutes?|hours?)\b/.exec(remaining)
        if (!part) {
          if (found) throw new InvalidAssistantCommandError(tx('Indica una duración válida para el temporizador.'))
          break
        }
        found = true
        const amount = readNumber(part[1])
        const unit = part[2]
        const multiplier = unit.startsWith('hora') || unit.startsWith('hour') ? 3_600 : unit.startsWith('minuto') || unit.startsWith('minute') ? 60 : 1
        if (!amount || amount <= 0 || units.has(multiplier)) throw new InvalidAssistantCommandError(tx('Indica una duración válida para el temporizador.'))
        units.add(multiplier)
        durationSeconds += amount * multiplier
        remaining = remaining.slice(part[0].length)
        const next = /^\s+(?:y|and)\s+/.exec(remaining)
        if (!next) break
        remaining = remaining.slice(next[0].length)
      }
      if (found) {
        if (durationSeconds > 86_400) throw new InvalidAssistantCommandError(tx('El temporizador no puede superar 24 horas.'))
        return proposal(
          { type: 'start_timer', args: { label: tx('Temporizador'), durationSeconds } },
          tx('Preparar un temporizador. No empezará hasta que lo confirmes.'),
        )
      }
    }

    if (text.includes('tiempo') || text.includes('llover') || text.includes('temperatura') || text.includes('weather') || text.includes('rain') || text.includes('temperature')) {
      const weatherText = text.replace(/\b(?:esta|por la|de la) manana\b/g, 'hoy')
      if (new RegExp(`\\bpasado manana\\b|\\bday after tomorrow\\b|\\b(?:ayer|anteayer|yesterday)\\b|\\b(?:${WEEKDAY_NAMES}|fin de semana)\\b|\\bel (?:dia )?\\d|\\bde (?:${MONTH_NAMES})\\b`).test(weatherText)) throw new InvalidAssistantCommandError(tx('Por ahora puedo consultar el tiempo de hoy, mañana o la semana que viene.'))
      const nextWeek = /semana (?:que viene|proxima|siguiente)|proxima semana|next week/.test(text)
      if (!nextWeek && /\bsemana\b|\bweek\b/.test(text)) throw new InvalidAssistantCommandError(tx('Por ahora puedo consultar el tiempo de hoy, mañana o la semana que viene.'))
      const period = nextWeek ? 'next_week' : weatherText.includes('manana') || weatherText.includes('tomorrow') ? 'tomorrow' : text.includes('ahora') || text.includes('now') ? 'now' : 'today'
      return proposal({ type: 'get_weather', args: { period } }, tx('Consultar la previsión disponible para Casa.'))
    }

    if (/^[¿]?(?:que tengo manana|what do i have tomorrow)[?]?$/.test(text) || text.includes('agenda') || text.includes('calendario') || text.includes('eventos') || text.includes('tareas') || /\b(?:cumpleanos|birthdays?)\b/.test(text) || /\b(?:que tengo|what do i have)\b.*\b(?:este mes|el mes que viene|this month|next month)\b/.test(text) || text.includes('que tengo esta semana') || text.includes('que tengo la semana que viene') || text.includes('que tengo la proxima semana') || text.includes('que tengo el ') || new RegExp(`\\bque tengo en (?:${MONTH_NAMES})\\b`).test(text) || text.includes('que tengo pasado manana') || text.includes('schedule') || text.includes('calendar') || text.includes('events') || text.includes('tasks') || text.includes('what do i have this week') || text.includes('what do i have next week') || text.includes('what do i have on ') || text.includes('what do i have the day after tomorrow')) {
      if (/\b(ayer|yesterday)\b|semana pasada|last week/.test(text)) {
        throw new InvalidAssistantCommandError(tx('Todavía no puedo consultar esa fecha. Prueba con hoy, mañana, esta semana o la semana que viene.'))
      }
      const birthdaysOnly = /\b(?:cumpleanos|birthdays?)\b/.test(text) && !/\b(?:tareas?|tasks?|eventos?|events?)\b/.test(text)
      if (birthdaysOnly && /\b(?:cuando|when)\b/.test(text)) throw new InvalidAssistantCommandError(tx('Todavía no puedo buscar un cumpleaños por nombre. Pregunta por un mes, por ejemplo: «¿Qué cumpleaños hay en enero?».'))
      const tasksOnly = /\b(?:tareas?|tasks?)\b/.test(text) && !/\b(?:eventos?|events?|cumpleanos|birthdays?)\b/.test(text)
      const completedTasks = /\b(?:completadas?|terminadas?|hechas?|completed|finished)\b/.test(text)
      // Sin fecha: los cumpleaños del próximo mes; las tareas pendientes incluyen las atrasadas.
      const allPendingTasks = tasksOnly && !completedTasks
      let from = allPendingTasks ? addDaysToDateKey(today, -14) : today
      let to = allPendingTasks ? addDaysToDateKey(today, 17) : birthdaysOnly ? addDaysToDateKey(today, 31) : tomorrow
      let undated = false
      const monthOnly = new RegExp(`\\b(?:en|de) (${MONTH_NAMES})\\b`).exec(text)
      const nextWeek = /semana (?:que viene|proxima|siguiente)|proxima semana|next week/.test(text)
      const weekend = /\bfin de semana\b/.test(text)
      const thisWeek = /esta semana|semana actual|this week/.test(text)
      const thisMonth = /\b(?:este mes|mes actual|this month)\b/.test(text)
      const nextMonth = /\b(?:el mes que viene|mes siguiente|proximo mes|next month)\b/.test(text)
      const weekdayMatches = [...text.matchAll(/\b(domingo|lunes|martes|miercoles|jueves|viernes|sabado|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/g)]
      const isoDate = /\b(\d{4}-\d{2}-\d{2})\b/.exec(text)
      const slashDate = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/.exec(text)
      const namedDate = /\b(\d{1,2}|[a-z]+(?:\s+y\s+[a-z]+)?)\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)(?:\s+de\s+(\d{4}))?\b/.exec(text)
      if (Number(nextWeek) + Number(thisWeek) + Number(thisMonth) + Number(nextMonth) > 1 || ((thisMonth || nextMonth) && (weekdayMatches.length > 0 || isoDate || slashDate || namedDate)) || weekdayMatches.length > 1 || (weekdayMatches.length > 0 && (isoDate || slashDate || namedDate)) || Number(Boolean(isoDate)) + Number(Boolean(slashDate)) + Number(Boolean(namedDate)) > 1) throw new InvalidAssistantCommandError(tx('Indica un solo día para consultar la agenda.'))
      if (isoDate || slashDate || namedDate) {
        const day = namedDate ? readNumber(namedDate[1]) : slashDate ? Number(slashDate[1]) : null
        const year = namedDate?.[3] ?? slashDate?.[3] ?? today.slice(0, 4)
        const requested = isoDate ? isoDate[1] : namedDate ? `${year}-${String(MONTHS[namedDate[2]]).padStart(2, '0')}-${String(day).padStart(2, '0')}` : `${year}-${slashDate![2].padStart(2, '0')}-${String(day).padStart(2, '0')}`
        // Sin año, «el 6 de enero» preguntado en diciembre es el próximo enero.
        const date = !isoDate && !namedDate?.[3] && !slashDate?.[3] && requested < today ? `${Number(year) + 1}${requested.slice(4)}` : requested
        const parsed = new Date(`${date}T12:00:00Z`)
        if (((namedDate || slashDate) && (!day || day < 1 || day > 31)) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) throw new InvalidAssistantCommandError(tx('Esa fecha no es válida. Comprueba el día, mes y año.'))
        from = date
        to = date
      } else if (weekdayMatches.length === 1) {
        if (!nextWeek && !thisWeek && /\b(proximo|proxima|siguiente|que viene|next)\b/.test(text)) throw new InvalidAssistantCommandError(tx('Indica si te refieres a esta semana o a la semana que viene.'))
        const currentWeekday = new Date(`${today}T12:00:00Z`).getUTCDay()
        const targetWeekday = WEEKDAYS[weekdayMatches[0][1]]
        const startOfWeek = addDaysToDateKey(today, -((currentWeekday + 6) % 7))
        from = nextWeek || thisWeek
          ? addDaysToDateKey(startOfWeek, ((targetWeekday + 6) % 7) + (nextWeek ? 7 : 0))
          : addDaysToDateKey(today, (targetWeekday - currentWeekday + 7) % 7)
        to = from
      } else if (/\b(?:el|dia|on)\s+\d{1,2}\b/.test(text)) {
        throw new InvalidAssistantCommandError(tx('Indica el día, el mes y el año que quieres consultar.'))
      } else if (thisMonth || nextMonth) {
        const [year, month] = today.split('-').map(Number)
        const first = new Date(Date.UTC(year, month - 1 + Number(nextMonth), 1))
        const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0))
        from = first.toISOString().slice(0, 10)
        to = last.toISOString().slice(0, 10)
      } else if (weekend) {
        const weekday = new Date(`${today}T12:00:00Z`).getUTCDay()
        const sunday = addDaysToDateKey(today, (7 - weekday) % 7 + (nextWeek ? 7 : 0))
        from = addDaysToDateKey(sunday, -1) < today ? today : addDaysToDateKey(sunday, -1)
        to = sunday
      } else if (nextWeek || thisWeek) {
        const weekday = new Date(`${today}T12:00:00Z`).getUTCDay()
        from = addDaysToDateKey(today, -((weekday + 6) % 7) + (nextWeek ? 7 : 0))
        to = addDaysToDateKey(from, 6)
      } else if (/\bpasado manana\b|\bday after tomorrow\b/.test(text)) {
        from = addDaysToDateKey(today, 2)
        to = from
      } else if (/\b(manana|tomorrow)\b/.test(text)) {
        from = tomorrow
        to = tomorrow
      } else if (/\b(hoy|today)\b/.test(text)) {
        from = today
        to = today
      } else if (monthOnly) {
        const month = MONTHS[monthOnly[1]]
        const year = Number(today.slice(0, 4)) + Number(month < Number(today.slice(5, 7)))
        from = `${year}-${String(month).padStart(2, '0')}-01`
        to = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
      } else {
        undated = true
      }
      return proposal(
        { type: 'get_calendar', args: { from: `${from}T00:00:00`, to: `${to}T23:59:59`, ...(birthdaysOnly ? { type: 'birthday' } : tasksOnly ? { type: 'task', ...(completedTasks ? { taskStatus: 'completed' } : undated ? { taskStatus: 'pending' } : {}) } : /\b(?:eventos?|events?)\b/.test(text) && !/\b(?:tareas?|tasks?|cumpleanos|birthdays?)\b/.test(text) ? { type: 'event' } : {}) } },
        tx('Consultar la agenda del intervalo solicitado.'),
      )
    }

    if (text.includes('mis notas') || /\bque notas (?:tengo|hay)\b/.test(text) || text.includes('notas recientes') || text.includes('recordatorios recientes') || text.includes('my notes') || text.includes('recent notes') || text.includes('recent reminders')) {
      return proposal({ type: 'get_notes', args: { limit: 5 } }, tx('Consultar las notas recientes guardadas localmente.'))
    }

    const alarmRequest = new RegExp(`\\balarma?(?: (.*?))??(?: (?:a|para|at|for))?(?: las?)? (${SPOKEN_TIME_PATTERN})(?: (.*))?$`).exec(plainText(text))
    if (alarmRequest && !/\b(?:como|how)\b/.test(text)) {
      const [, before = '', timeText, after = ''] = alarmRequest
      if (Number(/^\d+/.exec(timeText)?.[0] ?? 0) > 23 || Number(/:(\d{2})/.exec(timeText)?.[1] ?? 0) > 59) throw new InvalidAssistantCommandError(tx('La hora de la alarma no es válida.'))
      const time = parseSpokenTime(timeText)
      const repeatDays = parseSpokenDays([before, after].filter(Boolean).join(' '))
      if (!time || !repeatDays) throw new InvalidAssistantCommandError(tx('Indica la hora y, si quieres, los días. Ejemplo: «Pon una alarma a las 7:30 de lunes a viernes».'))
      const hour = spokenHourIn24h(time.hour, time.half)
      const { minute } = time
      const at = `${tomorrow}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`
      return proposal(
        { type: 'create_alarm', args: { label: tx('Alarma'), at, repeatDays } },
        tx(repeatDays.length === 7 ? 'Preparar una alarma diaria. No se guardará hasta que la confirmes.' : 'Preparar una alarma. No se guardará hasta que la confirmes.'),
      )
    }

    if (text.includes('como') || text.includes('ayuda') || text.includes('donde') || text.includes('how') || text.includes('help') || text.includes('where')) {
      return proposal({ type: 'get_local_help', args: { topic: request.text.trim().slice(0, 200) } }, tx('Buscar instrucciones incluidas en la aplicación.'))
    }

    throw new InvalidAssistantCommandError(tx('No he entendido la petición en modo local. Prueba una de las sugerencias o abre el módulo manual.'))
  }
}
