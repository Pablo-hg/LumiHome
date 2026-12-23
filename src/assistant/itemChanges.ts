import { addDaysToDateKey, dateKeyToDayNumber, toLocalDateKey } from '../calendarRecurrence'
import { joinCalendarCopies } from '../calendarCopies'
import type { CalendarEvent, DashboardState, Note } from '../dashboardState'
import { txFor, type SupportedLanguage } from '../i18n'
import type { TranslationKey } from '../i18n/translations'
import { parseNoteList } from '../noteList'
import { pauseTimer, startTimer } from '../timerLogic'
import type { TOptions } from 'i18next'
import { assistantDateText } from './dateText'
import { taskReminderTime } from './taskReminder'

type ItemKind = 'event' | 'task' | 'note' | 'any'
type AlarmAction = 'delete' | 'enable' | 'disable' | 'move'
type TimerAction = 'cancel' | 'pause' | 'resume'
type ListAction = 'add' | 'remove' | 'check'

/** Lo que se pide; todavía no se sabe a qué elemento guardado se refiere. */
export type AssistantChangeRequest =
  | { type: 'request_item_change'; args: { title: string; kind: ItemKind; action: 'delete' | 'move'; date?: string; newDate?: string; newTime?: string; newTimeAmbiguous?: boolean } }
  | { type: 'request_alarm_change'; args: { action: AlarmAction; time?: string; timeAmbiguous?: boolean; newTime?: string; newTimeAmbiguous?: boolean } }
  | { type: 'request_timer_change'; args: { action: TimerAction; label?: string } }
  | { type: 'request_list_change'; args: { list: string; action: ListAction; items: string[] } }

/** Lo que se confirma. `expected` impide aplicarlo si el elemento cambia mientras tanto. */
export type AssistantChange =
  | { type: 'delete_calendar_item'; args: { id: string; expected: string; title: string; date: string; timeZone: string; series: boolean } }
  | { type: 'move_calendar_item'; args: { id: string; expected: string; title: string; date: string; timeZone: string; newDate: string; newStart: string; newEnd: string; allDay: boolean } }
  | { type: 'archive_note'; args: { id: string; expected: string; title: string } }
  | { type: 'update_alarm'; args: { id: string; expected: string; label: string; time: string; action: AlarmAction; newTime?: string } }
  | { type: 'update_timer'; args: { id: string; expected: string; label: string; action: TimerAction } }
  | { type: 'update_list'; args: { id: string | null; expected: string; title: string; action: ListAction; items: string[] } }

export const CHANGE_REQUEST_TYPES = ['request_item_change', 'request_alarm_change', 'request_timer_change', 'request_list_change'] as const
export const CHANGE_TYPES = ['delete_calendar_item', 'move_calendar_item', 'archive_note', 'update_alarm', 'update_timer', 'update_list'] as const

type Check = (value: unknown) => boolean
const text = (max: number): Check => (value) => typeof value === 'string' && value.trim().length > 0 && value.length <= max
const oneOf = (...values: string[]): Check => (value) => typeof value === 'string' && values.includes(value)
const flag: Check = (value) => typeof value === 'boolean'
const time: Check = (value) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
const date: Check = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
const zone: Check = (value) => { try { new Intl.DateTimeFormat('en', { timeZone: value as string }).format(); return text(100)(value) } catch { return false } }
const items: Check = (value) => Array.isArray(value) && value.length > 0 && value.length <= 20 && value.every(text(120))
const saved = { id: text(200), expected: text(2_000_000) }

const SCHEMAS: Record<(typeof CHANGE_REQUEST_TYPES)[number] | (typeof CHANGE_TYPES)[number], { required: Record<string, Check>; optional?: Record<string, Check> }> = {
  request_item_change: { required: { title: text(120), kind: oneOf('event', 'task', 'note', 'any'), action: oneOf('delete', 'move') }, optional: { date, newDate: date, newTime: time, newTimeAmbiguous: flag } },
  request_alarm_change: { required: { action: oneOf('delete', 'enable', 'disable', 'move') }, optional: { time, timeAmbiguous: flag, newTime: time, newTimeAmbiguous: flag } },
  request_timer_change: { required: { action: oneOf('cancel', 'pause', 'resume') }, optional: { label: text(120) } },
  request_list_change: { required: { list: text(60), action: oneOf('add', 'remove', 'check'), items } },
  delete_calendar_item: { required: { ...saved, title: text(500), date, timeZone: zone, series: flag } },
  move_calendar_item: { required: { ...saved, title: text(500), date, timeZone: zone, newDate: date, newStart: time, newEnd: time, allDay: flag } },
  archive_note: { required: { ...saved, title: text(500) } },
  update_alarm: { required: { ...saved, label: text(500), time, action: oneOf('delete', 'enable', 'disable', 'move') }, optional: { newTime: time } },
  update_timer: { required: { ...saved, label: text(500), action: oneOf('cancel', 'pause', 'resume') } },
  update_list: { required: { id: (value) => value === null || text(200)(value), expected: (value) => typeof value === 'string', title: text(500), action: oneOf('add', 'remove', 'check'), items } },
}

export const isChangeType = (type: string): type is keyof typeof SCHEMAS => Object.hasOwn(SCHEMAS, type)

/** Devuelve null si faltan datos, sobran o no son válidos. */
export function validateChange(type: keyof typeof SCHEMAS, args: Record<string, unknown>): AssistantChangeRequest | AssistantChange | null {
  const { required, optional = {} } = SCHEMAS[type]
  const valid = Object.entries(required).every(([key, check]) => check(args[key])) && Object.entries(args).every(([key, value]) => Object.hasOwn(required, key) || Object.hasOwn(optional, key) && optional[key](value))
  if (!valid || args.action === 'move' && (type === 'request_item_change' ? !args.newDate && !args.newTime : !args.newTime)) return null
  return { type, args: { ...args } } as AssistantChangeRequest | AssistantChange
}

const STOP_WORDS = new Set(['el', 'la', 'los', 'las', 'de', 'del', 'con', 'mi', 'al', 'a', 'un', 'una', 'para'])
const words = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.filter((word) => !STOP_WORDS.has(word)).map((word) => word === 'cumple' ? 'cumpleanos' : word) ?? []
const sameWords = (a: string, b: string) => words(a).join(' ') === words(b).join(' ')
const containsWords = (title: string, query: string) => {
  const terms = words(query)
  return terms.length > 0 && terms.every((term) => words(title).includes(term))
}
/** Un título exacto gana a los que solo lo contienen. */
const bestMatches = <T,>(candidates: T[], title: (item: T) => string, query: string) => {
  const exact = candidates.filter((item) => sameWords(title(item), query))
  return exact.length ? exact : candidates.filter((item) => containsWords(title(item), query))
}

const minutesOf = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
const otherHalf = (value: string) => clock((minutesOf(value) + 720) % 1440)

/** «A las 6» sobre algo que era por la tarde son las 18:00. */
function clarifiedTime(value: string, ambiguous: boolean | undefined, current: string) {
  if (!ambiguous) return value
  if (value.startsWith('12')) return value
  return (value >= '12:00') === (current >= '12:00') ? value : otherHalf(value)
}

/** Elige el elemento guardado al que se refiere la petición, o explica por qué no puede. */
export function prepareChange(state: DashboardState, command: AssistantChangeRequest, now: Date): AssistantChange {
  const language = state.preferences.assistantLanguage
  const tx = (key: TranslationKey, options?: TOptions) => txFor(language, key, options)
  const fail = (key: TranslationKey, options?: TOptions): never => { throw new Error(tx(key, options)) }

  if (command.type === 'request_timer_change') {
    const { action, label } = command.args
    const possible = state.timers.filter((timer) => action === 'pause' ? timer.endsAt : action === 'resume' ? !timer.endsAt : true)
    const named = label ? bestMatches(possible, (timer) => timer.label, label) : possible
    const running = named.filter((timer) => timer.endsAt)
    const matches = !label && action === 'cancel' && running.length === 1 ? running : named
    if (!matches.length) fail(action === 'resume' ? 'No hay ningún temporizador pausado.' : 'No hay ningún temporizador en marcha con esos datos.')
    if (matches.length > 1) fail('Tienes varios temporizadores: {{names}}. Di cuál por su nombre o ábrelos en Reloj.', { names: matches.map((timer) => timer.label).join(', ') })
    const timer = matches[0]
    return { type: 'update_timer', args: { id: timer.id, expected: JSON.stringify(timer), label: timer.label || tx('Temporizador'), action } }
  }

  if (command.type === 'request_alarm_change') {
    const { action, time: spoken, timeAmbiguous, newTime, newTimeAmbiguous } = command.args
    const matches = state.alarms.filter((alarm) => spoken
      ? alarm.time === spoken || timeAmbiguous && alarm.time === otherHalf(spoken)
      : action === 'enable' ? !alarm.enabled : action === 'disable' ? alarm.enabled : true)
    if (!matches.length) fail('No he encontrado esa alarma. Revísala en Reloj.')
    if (matches.length > 1) fail('Tienes varias alarmas: {{times}}. Indica la hora de la que quieres cambiar.', { times: matches.map((alarm) => alarm.time).join(', ') })
    const alarm = matches[0]
    if (action === 'enable' && alarm.enabled) fail('Esa alarma ya está activada.')
    if (action === 'disable' && !alarm.enabled) fail('Esa alarma ya está desactivada.')
    return { type: 'update_alarm', args: { id: alarm.id, expected: JSON.stringify(alarm), label: alarm.label || tx('Alarma'), time: alarm.time, action, ...(newTime ? { newTime: clarifiedTime(newTime, newTimeAmbiguous, alarm.time) } : {}) } }
  }

  if (command.type === 'request_list_change') {
    const { action, items: wanted } = command.args
    const note = findList(state, command.args.list, tx)
    if (action === 'add' && note && changeListContent(note, 'add', wanted).length > 2_000) fail('La lista no admite más texto. Borra algo antes en Notas.')
    if (action === 'add') return { type: 'update_list', args: { id: note?.id ?? null, expected: note ? JSON.stringify(note) : '', title: note?.title ?? newListTitle(command.args.list, tx), action, items: wanted } }
    if (!note) return fail('No he encontrado esa lista en Notas.')
    const lines = parseNoteList(note.content).filter((line) => line.text.trim() && !(action === 'check' && line.checked))
    const found = wanted.map((item) => {
      const matches = bestMatches(lines, (line) => line.text, item)
      if (matches.length !== 1) fail(matches.length ? 'Hay varios elementos parecidos a «{{item}}». Dilo más completo.' : '«{{item}}» no está en la lista.', { item })
      return matches[0].text
    })
    return { type: 'update_list', args: { id: note.id, expected: JSON.stringify(note), title: note.title, action, items: found } }
  }

  const { title, kind, action, date: on, newDate, newTime, newTimeAmbiguous } = command.args
  if (kind === 'note') {
    if (action === 'move') fail('Las notas no se pueden mover de fecha.')
    const matches = bestMatches(state.notes.filter((note) => !note.archived), (note) => note.title, title)
    if (!matches.length) fail('No he encontrado una nota activa con ese título.')
    if (matches.length > 1) fail('He encontrado varias: {{names}}. Di el título completo.', { names: matches.slice(0, 5).map((note) => note.title).join('; ') })
    return { type: 'archive_note', args: { id: matches[0].id, expected: JSON.stringify(matches[0]), title: matches[0].title } }
  }
  const today = toLocalDateKey(now)
  const candidates = bestMatches(joinCalendarCopies(state.calendarEvents).filter((item) => item.source !== 'native' && item.syncStatus !== 'pending-delete' && !item.completed && (kind === 'any' || kind === 'event' && item.type !== 'task' || item.type === kind) && (!on || item.date === on)), (item) => item.title, title)
  const upcoming = candidates.filter((item) => item.recurrence !== 'none' || item.endDate >= today)
  const lastPast = candidates.reduce((latest, item) => item.date > latest ? item.date : latest, '')
  const matches = on ? candidates : upcoming.length ? upcoming : candidates.filter((item) => item.date === lastPast)
  if (!matches.length) fail('No he encontrado «{{title}}» en la agenda.', { title })
  if (matches.length > 1) fail('He encontrado varias: {{names}}. Di el título completo o el día.', { names: matches.slice(0, 5).map((item) => `${item.title} (${assistantDateText(item.date, now, item.timeZone, language)})`).join('; ') })
  const item = matches[0]
  if (item.source !== 'local') fail('«{{title}}» viene de otro calendario. Cámbialo en Google u Outlook.', { title: item.title })
  if (item.sendTo?.length) fail('«{{title}}» se está enviando a otro calendario. Espera a que termine y cámbialo allí.', { title: item.title })
  const base = { id: item.id, expected: JSON.stringify(item), title: item.title || tx('Sin título'), date: item.date, timeZone: item.timeZone }
  if (action === 'delete') return { type: 'delete_calendar_item', args: { ...base, series: item.recurrence !== 'none' } }

  if (item.recurrence !== 'none') fail('Solo puedo mover elementos sin repetición. Cámbialo en Calendario.')
  if (item.allDay && newTime && newTimeAmbiguous) fail('Indica si es por la mañana o por la tarde. Ejemplo: «a las 5 de la tarde».')
  const targetDate = newDate ?? item.date
  const start = newTime ? clarifiedTime(newTime, newTimeAmbiguous, item.startTime) : item.startTime
  const allDay = item.allDay && !newTime
  const length = item.allDay ? (item.type === 'task' ? 0 : 60) : item.date === item.endDate ? minutesOf(item.endTime) - minutesOf(item.startTime) : null
  const end = allDay || length === null ? item.endTime : clock(Math.min(1439, minutesOf(start) + length))
  if (targetDate < today || !allDay && targetDate === today && start <= now.toTimeString().slice(0, 5)) fail('Ese momento ya ha pasado. Elige otro posterior.')
  if (targetDate === item.date && start === item.startTime && allDay === item.allDay) fail('«{{title}}» ya está en ese día y hora.', { title: item.title })
  return { type: 'move_calendar_item', args: { ...base, newDate: targetDate, newStart: start, newEnd: end, allDay } }
}

type Translate = (key: TranslationKey, options?: TOptions) => string
const isShopping = (name: string) => sameWords(name, 'compra')
const newListTitle = (name: string, tx: Translate) => isShopping(name) ? tx('Lista de la compra') : tx('Lista de {{name}}', { name })

function findList(state: DashboardState, name: string, tx: Translate): Note | undefined {
  const matches = state.notes.filter((note) => !note.archived && note.type !== 'drawing' && sameWords(note.title.replace(/^\s*lista\b/i, ''), name))
  const lists = matches.filter((note) => note.type === 'list')
  const usable = lists.length ? lists : matches
  if (usable.length > 1) throw new Error(tx('Tienes varias listas con ese nombre. Cámbiales el título en Notas.'))
  return usable[0]
}

export function readList(state: DashboardState, name: string, language: SupportedLanguage | undefined, tx: Translate) {
  const note = findList(state, name, tx)
  if (!note) return tx('No he encontrado esa lista en Notas.')
  const pending = parseNoteList(note.content).filter((line) => !line.checked && line.text.trim()).map((line) => line.text.trim())
  if (!pending.length) return tx('No queda nada pendiente en «{{title}}».', { title: note.title })
  return tx('En «{{title}}» tienes: {{items}}.', { title: note.title, items: new Intl.ListFormat(language ?? 'es', { style: 'long', type: 'conjunction' }).format(pending) })
}

function changeListContent(note: Pick<Note, 'type' | 'content'>, action: ListAction, wanted: string[]) {
  if (action === 'add') return [...(note.content.trim() ? [note.content.trimEnd()] : []), ...wanted.map((item) => note.type === 'list' ? `- [ ] ${item}` : item)].join('\n')
  const left = [...wanted]
  return note.content.split('\n').flatMap((line) => {
    const parsed = parseNoteList(line)[0]
    const index = parsed && !(action === 'check' && parsed.checked) ? left.indexOf(parsed.text) : -1
    if (index < 0) return [line]
    left.splice(index, 1)
    return action === 'remove' ? [] : [`- [x] ${parsed.text}`]
  }).join('\n')
}

function moved(item: CalendarEvent, change: Extract<AssistantChange, { type: 'move_calendar_item' }>['args'], now: Date, createId: () => string): CalendarEvent {
  const days = dateKeyToDayNumber(change.newDate) - dateKeyToDayNumber(item.date)
  const shift = (days * 1440 + (change.allDay || item.allDay ? 0 : minutesOf(change.newStart) - minutesOf(item.startTime))) * 60_000
  const upcoming = (reminder: { date: string; time: string }) => new Date(`${reminder.date}T${reminder.time}:00`).getTime() > now.getTime()
  // El aviso conserva su antelación. Una tarea que gana hora recibe el aviso habitual.
  const reminders = item.reminders.map((reminder) => {
    const at = new Date(Date.parse(`${reminder.date}T${reminder.time}:00Z`) + shift).toISOString()
    return { ...reminder, date: at.slice(0, 10), time: at.slice(11, 16) }
  })
  if (item.type === 'task' && item.allDay && !change.allDay && !reminders.length) reminders.push({ id: createId(), ...taskReminderTime(change.newDate, change.newStart) })
  return { ...item, date: change.newDate, endDate: addDaysToDateKey(item.endDate, days), startTime: change.newStart, endTime: change.newEnd, allDay: change.allDay, reminders: reminders.filter(upcoming), updatedAt: now.toISOString() }
}

/** Aplica un cambio ya confirmado. */
export function applyChange(state: DashboardState, command: AssistantChange, environment: { now: Date; createId: () => string }, tx: Translate, language?: SupportedLanguage): { state: DashboardState; response: string; openPage: 'calendar' | 'notes' | 'clock' } {
  const { now, createId } = environment
  const current = <T extends { id: string }>(list: T[]) => {
    const found = list.find((item) => item.id === command.args.id)
    if (!found || JSON.stringify(found) !== command.args.expected) throw new Error(tx('Esto ha cambiado o ya no está disponible. Vuelve a pedirlo.'))
    return found
  }
  const replace = <T extends { id: string }>(list: T[], next: T) => list.map((item) => item.id === next.id ? next : item)

  switch (command.type) {
    case 'delete_calendar_item': {
      const item = current(state.calendarEvents)
      if (item.source !== 'local') throw new Error(tx('Esto ha cambiado o ya no está disponible. Vuelve a pedirlo.'))
      return { state: { ...state, calendarEvents: state.calendarEvents.filter((event) => event.id !== item.id) }, response: tx('«{{title}}» borrado de la agenda.', { title: command.args.title }), openPage: 'calendar' }
    }
    case 'move_calendar_item': {
      const item = current(state.calendarEvents)
      if (item.source !== 'local' || item.recurrence !== 'none') throw new Error(tx('Esto ha cambiado o ya no está disponible. Vuelve a pedirlo.'))
      const next = moved(item, command.args, now, createId)
      const when = assistantDateText(next.date, now, next.timeZone, language)
      return { state: { ...state, calendarEvents: replace(state.calendarEvents, next) }, response: next.allDay ? tx('«{{title}}» pasa a {{date}}.', { title: command.args.title, date: when }) : tx('«{{title}}» pasa a {{date}} a las {{time}}.', { title: command.args.title, date: when, time: next.startTime }), openPage: 'calendar' }
    }
    case 'archive_note': {
      const note = current(state.notes)
      return { state: { ...state, notes: replace(state.notes, { ...note, archived: true, pinned: false, updatedAt: now.toISOString() }) }, response: tx('Nota «{{title}}» archivada. Puedes recuperarla en Notas.', { title: command.args.title }), openPage: 'notes' }
    }
    case 'update_alarm': {
      const alarm = current(state.alarms)
      const { action, newTime } = command.args
      const alarms = action === 'delete' ? state.alarms.filter((item) => item.id !== alarm.id) : replace(state.alarms, action === 'move' ? { ...alarm, time: newTime!, enabled: true } : { ...alarm, enabled: action === 'enable' })
      const response = action === 'move' ? tx('La alarma de las {{time}} pasa a las {{newTime}}.', { time: alarm.time, newTime }) : tx(action === 'delete' ? 'Alarma de las {{time}} borrada.' : action === 'enable' ? 'Alarma de las {{time}} activada.' : 'Alarma de las {{time}} desactivada.', { time: alarm.time })
      return { state: { ...state, alarms }, response, openPage: 'clock' }
    }
    case 'update_timer': {
      const timer = current(state.timers)
      const { action, label } = command.args
      const timers = action === 'cancel' ? state.timers.filter((item) => item.id !== timer.id) : replace(state.timers, action === 'pause' ? pauseTimer(timer, now) : startTimer(timer, now))
      return { state: { ...state, timers }, response: tx(action === 'cancel' ? 'Temporizador «{{name}}» cancelado.' : action === 'pause' ? 'Temporizador «{{name}}» en pausa.' : 'Temporizador «{{name}}» en marcha.', { name: label }), openPage: 'clock' }
    }
    case 'update_list': {
      const { action, items: wanted, title } = command.args
      const names = new Intl.ListFormat(language ?? 'es', { style: 'long', type: 'conjunction' }).format(wanted)
      const timestamp = now.toISOString()
      const response = tx(action === 'add' ? 'He añadido {{items}} a «{{title}}».' : action === 'remove' ? 'He quitado {{items}} de «{{title}}».' : 'He tachado {{items}} en «{{title}}».', { items: names, title })
      if (command.args.id === null) {
        const note: Note = { id: createId(), type: 'list', title, content: changeListContent({ type: 'list', content: '' }, 'add', wanted), drawing: [], drawingPosition: 'below', drawingVisible: true, color: 'coral', pinned: false, reminderAt: null, archived: false, createdAt: timestamp, updatedAt: timestamp }
        return { state: { ...state, notes: [note, ...state.notes] }, response, openPage: 'notes' }
      }
      const note = current(state.notes)
      return { state: { ...state, notes: replace(state.notes, { ...note, content: changeListContent(note, action, wanted), updatedAt: timestamp }) }, response, openPage: 'notes' }
    }
  }
}

/** Título y datos de la tarjeta de confirmación. */
export function changeSummary(command: AssistantChange, tx: Translate, now: Date, language?: SupportedLanguage) {
  const { args } = command
  const day = (value: string, timeZone: string) => assistantDateText(value, now, timeZone, language)
  switch (command.type) {
    case 'delete_calendar_item':
      return { title: tx('Borrar de la agenda'), details: [tx('Título: {{value}}', { value: command.args.title }), command.args.series ? tx('Se borran todas sus repeticiones') : tx('Fecha: {{value}}', { value: day(command.args.date, command.args.timeZone) }), tx('No se puede deshacer')] }
    case 'move_calendar_item':
      return { title: tx('Cambiar de fecha u hora'), details: [tx('Título: {{value}}', { value: command.args.title }), tx('Ahora: {{value}}', { value: day(command.args.date, command.args.timeZone) }), tx('Nueva fecha: {{value}}', { value: day(command.args.newDate, command.args.timeZone) }), command.args.allDay ? tx('Todo el día') : tx('Nueva hora: {{value}}', { value: command.args.newStart })] }
    case 'archive_note':
      return { title: tx('Archivar nota'), details: [tx('Título: {{value}}', { value: command.args.title }), tx('Podrás recuperarla en Notas')] }
    case 'update_alarm':
      return { title: tx(command.args.action === 'delete' ? 'Borrar alarma' : command.args.action === 'enable' ? 'Activar alarma' : command.args.action === 'disable' ? 'Desactivar alarma' : 'Cambiar alarma'), details: [tx('Hora: {{value}}', { value: command.args.time }), tx('Etiqueta: {{value}}', { value: command.args.label }), ...(command.args.newTime ? [tx('Nueva hora: {{value}}', { value: command.args.newTime })] : [])] }
    case 'update_timer':
      return { title: tx(command.args.action === 'cancel' ? 'Cancelar temporizador' : command.args.action === 'pause' ? 'Pausar temporizador' : 'Reanudar temporizador'), details: [tx('Etiqueta: {{value}}', { value: command.args.label })] }
    case 'update_list':
      return { title: tx(command.args.action === 'add' ? 'Añadir a la lista' : command.args.action === 'remove' ? 'Quitar de la lista' : 'Tachar de la lista'), details: [tx('Lista: {{value}}', { value: command.args.title }), ...command.args.items, ...(args.id === null ? [tx('Se creará la lista en Notas')] : [])] }
  }
}
