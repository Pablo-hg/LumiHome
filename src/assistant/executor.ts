import { taskReminderTime } from './taskReminder'
import { parseNoteList } from '../noteList'
import { assistantDateText } from './dateText'
import type { AssistantCommand } from './contracts'
import { applyChange, changeSummary, readList } from './itemChanges'
import { DEFAULT_ALARM_SOUND } from '../alarmSounds'
import { joinCalendarCopies } from '../calendarCopies'
import { withPublishTargets } from '../calendarSync/publish'
import type { CalendarProviderId } from '../calendarSync/contracts'
import { providerLabel } from '../calendarSync/repository'
import { addDaysToDateKey, calendarOccurrenceForDate, eventForOccurrence, toLocalDateKey } from '../calendarRecurrence'
import type { AlarmWeekday, DashboardPageId, DashboardState, Note } from '../dashboardState'
import { weatherDescription, type WeatherForecast, type WeatherLocation } from '../weather'
import type { TOptions } from 'i18next'
import { activeLocale, tx as appTx, txFor, type SupportedLanguage } from '../i18n'
import type { TranslationKey } from '../i18n/translations'

export interface AssistantExecutionEnvironment {
  now: Date
  homeWeatherLocation: WeatherLocation | null
  homeWeatherForecast: WeatherForecast | null
  createId: () => string
  language?: SupportedLanguage
}

export interface AssistantExecutionResult {
  state: DashboardState
  response: string
  spokenResponse?: string
  openPage?: DashboardPageId
  noteCandidates?: { id: string; title: string }[]
}

/** Los días de alarma se guardan como en Android: 1 es domingo. Se leen de lunes a domingo. */
function alarmDaysText(weekdays: number[], language?: SupportedLanguage) {
  if (weekdays.length === 7) return translateFor(language)('todos los días')
  const names: TranslationKey[] = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
  const ordered = [...weekdays].sort((a, b) => (a + 5) % 7 - (b + 5) % 7)
  return new Intl.ListFormat(activeLocale(language), { style: 'long', type: 'conjunction' }).format(ordered.map((day) => translateFor(language)(names[day - 1]).toLocaleLowerCase(activeLocale(language))))
}

const unchanged = (state: DashboardState, response: string, openPage?: DashboardPageId): AssistantExecutionResult => ({ state, response, openPage })

const formatDateTime = (value: string, language?: SupportedLanguage) => new Intl.DateTimeFormat(activeLocale(language), { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
const translateFor = (language?: SupportedLanguage) => (key: TranslationKey, options?: TOptions) => language ? txFor(language, key, options) : appTx(key, options)

export const providerNames = (providers: CalendarProviderId[], language?: SupportedLanguage) => providers.map(providerLabel).join(language === 'en' ? ' and ' : ' y ')

function calendarCaveat(state: DashboardState, language?: SupportedLanguage) {
  const tx = translateFor(language)
  const hasExternal = state.calendarAccounts.some(account => account.enabled) || state.calendarEvents.some(event => event.source !== 'local' && event.source !== 'native')
  const offline = state.calendarAccounts.some(account => account.enabled && account.status !== 'connected')
  return (offline ? ` ${tx('Alguna cuenta no está sincronizada; los datos podrían no estar actualizados.')}` : '') +
    (hasExternal ? ` ${tx('Los calendarios externos pueden estar desactualizados y sus cambios o cancelaciones individuales de series podrían no reflejarse. Compruébalos en el calendario de origen.')}` : '')
}

export function formatTimerDuration(totalSeconds: number, language?: SupportedLanguage) {
  const tx = translateFor(language)
  const hours = Math.floor(totalSeconds / 3_600)
  const minutes = Math.floor((totalSeconds % 3_600) / 60)
  const seconds = totalSeconds % 60
  const parts: string[] = []
  if (hours) parts.push(tx(hours === 1 ? '{{count}} hora' : '{{count}} horas', { count: hours }))
  if (minutes) parts.push(tx(minutes === 1 ? '{{count}} minuto' : '{{count}} minutos', { count: minutes }))
  if (seconds) parts.push(tx(seconds === 1 ? '{{count}} segundo' : '{{count}} segundos', { count: seconds }))
  return new Intl.ListFormat(activeLocale(language), { style: 'long', type: 'conjunction' }).format(parts)
}

function helpForTopic(topic: string, language?: SupportedLanguage) {
  const tx = translateFor(language)
  const normalized = topic.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  if (/^(?:muchas )?gracias$/.test(normalized)) return tx('De nada.')
  if (normalized.includes('brillo') || normalized.includes('brightness')) return tx('Abre Ajustes y, en Pantalla y sonido, desactiva Brillo automático si quieres mover el control manual.')
  if (normalized.includes('nota') || normalized.includes('note')) return tx('Abre Notas y pulsa Nueva nota. También puedes pedirme «Guarda una nota: …» y confirmar la tarjeta.')
  if (normalized.includes('alarma') || normalized.includes('temporizador') || normalized.includes('alarm') || normalized.includes('timer')) return tx('Abre Reloj para ver, editar o detener alarmas y temporizadores.')
  if (normalized.includes('tiempo') || normalized.includes('weather')) return tx('Abre Tiempo, añade una ubicación y márcala como Casa para verla en el dashboard y el resumen.')
  if (normalized.includes('calendario') || normalized.includes('agenda') || normalized.includes('calendar') || normalized.includes('schedule')) return tx('Abre Calendario para crear eventos y tareas, configurar repeticiones y añadir recordatorios.')
  return tx('Puedo consultar tu día, el tiempo y la agenda; apuntar citas, tareas, avisos, notas y la lista de la compra; y manejar alarmas y temporizadores. Prueba con «Recuérdame mañana a las 10 de la mañana llamar al banco».')
}

function describeCalendarEvent(state: DashboardState, event: DashboardState['calendarEvents'][number], now: Date, language?: SupportedLanguage, completed = false) {
  const tx = translateFor(language)
  const calendar = state.externalCalendars.find((item) => item.provider === event.source && item.accountId === event.accountId && item.remoteId === event.calendarId)
  const formatDay = (date: string) => new Intl.DateTimeFormat(activeLocale(language), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC', ...(date.slice(0, 4) !== toLocalDateKey(now).slice(0, 4) ? { year: 'numeric' } : {}) }).format(new Date(`${date}T12:00:00Z`))
  const date = formatDay(event.date)
  const endDate = formatDay(event.endDate)
  const title = event.title || tx('Sin título')
  const multiDay = event.date !== event.endDate
  const sentence = event.allDay
    ? multiDay
      ? tx('Del {{date}} al {{endDate}} tienes {{title}} durante todo el día.', { date, endDate, title })
      : tx('El {{date}} tienes {{title}} durante todo el día.', { date, title })
    : multiDay
      ? tx('El {{date}} a las {{start}} empieza {{title}} y termina el {{endDate}} a las {{end}}.', { date, start: event.startTime, title, endDate, end: event.endTime })
      : event.startTime === event.endTime
        ? tx('El {{date}} tienes {{title}} a las {{start}}.', { date, title, start: event.startTime })
        : tx('El {{date}} tienes {{title}} de {{start}} a {{end}}.', { date, title, start: event.startTime, end: event.endTime })
  const source = event.source !== 'local' && event.source !== 'native' ? ` ${tx('Calendario: {{calendar}}.', { calendar: calendar?.name ?? event.source })}` : ''
  const status = event.syncStatus !== 'local' && event.syncStatus !== 'synced' ? ` ${tx('Sincronización pendiente o con error.')}` : ''
  return sentence + (completed ? ` ${tx('Completada.')}` : '') + source + status
}

export function executeAssistantCommand(
  state: DashboardState,
  command: AssistantCommand,
  environment: AssistantExecutionEnvironment,
): AssistantExecutionResult {
  const { now, homeWeatherForecast, homeWeatherLocation, createId } = environment
  const language = environment.language
  const tx = translateFor(language)

  switch (command.type) {
    case 'get_current_datetime': {
      if (command.args.part === 'time') {
        const time = new Intl.DateTimeFormat(activeLocale(language), { hour: '2-digit', minute: '2-digit' }).format(now)
        return unchanged(state, tx('Son las {{time}}.', { time }), 'clock')
      }
      const date = new Intl.DateTimeFormat(activeLocale(language), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now)
      return unchanged(state, tx('Hoy es {{date}}.', { date }), 'clock')
    }
    case 'get_daily_summary': {
      const events = joinCalendarCopies(state.calendarEvents).flatMap((event) => {
        const occurrence = calendarOccurrenceForDate(event, command.args.date)
        return occurrence ? [eventForOccurrence(event, occurrence)] : []
      }).filter((event) => !event.completed && event.syncStatus !== 'pending-delete')
      const alarms = state.alarms.filter((alarm) => alarm.enabled).length
      const weather = homeWeatherForecast
        ? tx('{{temperature}}°, {{description}} en {{location}}', { temperature: Math.round(homeWeatherForecast.current.temperature), description: weatherDescription(homeWeatherForecast.current.weatherCode, language).toLowerCase(), location: homeWeatherLocation?.name ?? 'Casa' })
        : tx('sin previsión disponible')
      const eventSummary = events.length ? tx(events.length === 1 ? '{{count}} elemento en la agenda' : '{{count}} elementos en la agenda', { count: events.length }) : ''
      const alarmSummary = tx(alarms === 1 ? '{{count}} alarma activa' : '{{count}} alarmas activas', { count: alarms })
      return unchanged(state, tx(events.length ? 'Hoy tienes {{events}} y {{alarms}}. Tiempo: {{weather}}.' : 'Hoy no tienes nada en la agenda y hay {{alarms}}. Tiempo: {{weather}}.', { events: eventSummary, alarms: alarmSummary, weather }) + calendarCaveat(state, language))
    }
    case 'get_weather': {
      if (!homeWeatherLocation || !homeWeatherForecast) return unchanged(state, tx('No hay una previsión de Casa disponible. Añade o actualiza una ubicación en Tiempo.'), 'weather')
      if (command.args.period === 'next_week') {
        const zone = homeWeatherLocation.timezone === 'auto' ? Intl.DateTimeFormat().resolvedOptions().timeZone : homeWeatherLocation.timezone
        let today: string
        try {
          const parts = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
          const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? ''
          today = `${part('year')}-${part('month')}-${part('day')}`
        } catch { today = toLocalDateKey(now) }
        const weekday = new Date(`${today}T12:00:00Z`).getUTCDay()
        const start = addDaysToDateKey(today, 7 - ((weekday + 6) % 7))
        const end = addDaysToDateKey(start, 6)
        const days = homeWeatherForecast.daily.filter((day) => day.date >= start && day.date <= end).sort((a, b) => a.date.localeCompare(b.date))
        if (!days.length) return unchanged(state, tx('No tengo datos de la previsión para la semana que viene. Actualiza el tiempo y vuelve a intentarlo.'), 'weather')
        const details = days.map((day) => {
          const date = new Intl.DateTimeFormat(activeLocale(language), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day.date}T12:00:00Z`))
          return tx('El {{date}}: {{description}}, máxima de {{maximum}}° y mínima de {{minimum}}°.', { date, description: weatherDescription(day.weatherCode, language).toLowerCase(), maximum: Math.round(day.temperatureMax), minimum: Math.round(day.temperatureMin) })
        }).join('\n')
        const partial = days.length < 7 ? ` ${tx('Solo tengo previsión para {{count}} de los 7 días; los demás no están disponibles.', { count: days.length })}` : ''
        return unchanged(state, tx('Previsión de la semana que viene en {{location}}:', { location: homeWeatherLocation.name }) + `\n${details}` + partial, 'weather')
      }
      // Una previsión descargada ayer todavía empieza por ayer: se busca por fecha.
      const requestedDate = addDaysToDateKey(toLocalDateKey(now), command.args.period === 'tomorrow' ? 1 : 0)
      const forecast = homeWeatherForecast.daily.find((day) => day.date === requestedDate) ?? homeWeatherForecast.daily[command.args.period === 'tomorrow' ? 1 : 0]
      if (!forecast) return unchanged(state, tx('La previsión solicitada todavía no está disponible.'), 'weather')
      if (command.args.period === 'now') {
        return unchanged(state, tx('Ahora hay {{temperature}}° y {{description}} en {{location}}.', { temperature: Math.round(homeWeatherForecast.current.temperature), description: weatherDescription(homeWeatherForecast.current.weatherCode, language).toLowerCase(), location: homeWeatherLocation.name }), 'weather')
      }
      const label = command.args.period === 'tomorrow' ? tx('Mañana') : tx('Hoy')
      return unchanged(state, tx('{{day}} en {{location}}: {{description}}, máxima de {{maximum}}° y mínima de {{minimum}}°.', { day: label, location: homeWeatherLocation.name, description: weatherDescription(forecast.weatherCode, language).toLowerCase(), maximum: Math.round(forecast.temperatureMax), minimum: Math.round(forecast.temperatureMin) }), 'weather')
    }
    case 'get_calendar': {
      const from = command.args.from.slice(0, 10)
      const to = command.args.to.slice(0, 10)
      const occurrences = new Map<string, typeof state.calendarEvents[number]>()
      const everyPendingTask = command.args.taskStatus === 'pending'
      const listedSeries = new Set<string>()
      for (let date = from; date <= to; date = addDaysToDateKey(date, 1)) {
        for (const event of joinCalendarCopies(state.calendarEvents)) {
          if (event.syncStatus === 'pending-delete' || (command.args.type && event.type !== command.args.type) || (command.args.taskStatus === 'completed' ? !event.completed : event.completed)) continue
          const occurrence = calendarOccurrenceForDate(event, date)
          if (!occurrence) continue
          if (everyPendingTask && event.recurrence !== 'none') {
            // De una tarea repetida basta con la próxima vez.
            if (date < toLocalDateKey(now) || listedSeries.has(event.id)) continue
            listedSeries.add(event.id)
          }
          occurrences.set(`${event.id}:${occurrence.startDate}`, eventForOccurrence(event, occurrence))
        }
      }
      const events = [...occurrences.values()].sort((a, b) => a.date.localeCompare(b.date) || (a.allDay ? '' : a.startTime).localeCompare(b.allDay ? '' : b.startTime) || a.title.localeCompare(b.title))
      const syncWarning = calendarCaveat(state, language)
      if (!events.length) {
        const formatDate = (date: string) => new Intl.DateTimeFormat(activeLocale(language), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))
        const fromDate = new Date(`${from}T12:00:00Z`)
        const lastDay = new Date(Date.UTC(fromDate.getUTCFullYear(), fromDate.getUTCMonth() + 1, 0)).getUTCDate()
        const fullMonth = from.slice(0, 7) === to.slice(0, 7) && from.slice(8) === '01' && Number(to.slice(8)) === lastDay
        const month = fullMonth ? new Intl.DateTimeFormat(activeLocale(language), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(fromDate) : ''
        const message = command.args.taskStatus === 'completed' ? (from === to
          ? tx('No hay tareas completadas el {{date}}.', { date: formatDate(from) })
          : tx('No hay tareas completadas entre el {{from}} y el {{to}}.', { from: formatDate(from), to: formatDate(to) })) : command.args.type === 'task' ? (from === to
          ? tx('No hay tareas pendientes el {{date}}.', { date: formatDate(from) })
          : tx('No hay tareas pendientes entre el {{from}} y el {{to}}.', { from: formatDate(from), to: formatDate(to) })) : command.args.type === 'birthday' ? (fullMonth
          ? tx('No hay cumpleaños en {{month}}.', { month }) : from === to
          ? tx('No hay cumpleaños el {{date}}.', { date: formatDate(from) })
          : tx('No hay cumpleaños entre el {{from}} y el {{to}}.', { from: formatDate(from), to: formatDate(to) })) : command.args.type === 'event' ? (from === to
          ? tx('No hay eventos pendientes el {{date}}.', { date: formatDate(from) })
          : tx('No hay eventos pendientes entre el {{from}} y el {{to}}.', { from: formatDate(from), to: formatDate(to) })) : from === to
          ? tx('No hay eventos ni tareas pendientes el {{date}}.', { date: formatDate(from) })
          : tx('No hay eventos ni tareas pendientes entre el {{from}} y el {{to}}.', { from: formatDate(from), to: formatDate(to) })
        return unchanged(state, message + syncWarning, 'calendar')
      }
      const details = events.map((event) => describeCalendarEvent(state, event, now, language, command.args.taskStatus === 'completed')).join('\n')
      const response = details + syncWarning
      if (response.length > 2_000) return { state, response, spokenResponse: tx('Hay {{count}} elementos en ese periodo. La lista completa está en la conversación.', { count: events.length }) + syncWarning, openPage: 'calendar' }
      return unchanged(state, response, 'calendar')
    }
    case 'find_calendar': {
      const words = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.filter((word) => !['el', 'la', 'los', 'las', 'de', 'del', 'con', 'mi', 'al', 'a', 'the', 'my'].includes(word)) ?? []
      const next = command.args.query === '*'
      const terms = words(command.args.query)
      const matches = joinCalendarCopies(state.calendarEvents).filter((event) => event.syncStatus !== 'pending-delete' && !event.completed && (next ? event.type === 'event' && event.source !== 'native' : terms.length > 0 && terms.every((term) => words(event.title).some((word) => word.startsWith(term)))))
      const today = toLocalDateKey(now)
      const time = now.toTimeString().slice(0, 5)
      const warning = calendarCaveat(state, language)
      for (let days = 0; matches.length > 0 && days <= 366; days += 1) {
        const date = addDaysToDateKey(today, days)
        const found = matches.flatMap((event) => {
          const occurrence = calendarOccurrenceForDate(event, date)
          return occurrence ? [eventForOccurrence(event, occurrence)] : []
        }).filter((event) => event.allDay || event.endDate > today || event.endTime >= time).sort((a, b) => a.startTime.localeCompare(b.startTime))
        if (found.length) return unchanged(state, found.slice(0, next ? 1 : 3).map((event) => describeCalendarEvent(state, event, now, language)).join('\n') + warning, 'calendar')
      }
      return unchanged(state, (next ? tx('No tienes ninguna cita en los próximos meses.') : tx('No he encontrado «{{query}}» en los próximos meses.', { query: command.args.query })) + warning, 'calendar')
    }
    case 'search_tasks': {
      const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ')
      const query = normalize(command.args.query)
      const tasks = state.calendarEvents.filter(event => event.type === 'task' && event.syncStatus !== 'pending-delete' && normalize(event.title).includes(query)).sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title))
      const warning = calendarCaveat(state, language)
      if (!tasks.length) return unchanged(state, tx('No he encontrado tareas con el título «{{query}}».', { query: command.args.query }) + warning, 'calendar')
      const descriptions = tasks.map(task => {
        const date = new Intl.DateTimeFormat(activeLocale(language), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${task.date}T12:00:00Z`))
        const calendar = state.externalCalendars.find(item => item.provider === task.source && item.accountId === task.accountId && item.remoteId === task.calendarId)
        const source = task.source !== 'local' && task.source !== 'native' ? ` ${tx('Calendario: {{calendar}}.', { calendar: calendar?.name ?? task.source })}` : ''
        const status = task.syncStatus !== 'local' && task.syncStatus !== 'synced' ? ` ${tx('Sincronización pendiente o con error.')}` : ''
        return tx(task.completed ? '«{{title}}» · {{date}} · completada' : '«{{title}}» · {{date}} · pendiente', { title: task.title, date }) + source + status
      }).join('\n')
      const response = tx(tasks.length === 1 ? 'He encontrado una tarea: {{tasks}}.' : 'He encontrado {{count}} tareas: {{tasks}}.', { count: tasks.length, tasks: descriptions }) + warning
      if (response.length > 2_000 || tasks.length > 10) return { state, response, spokenResponse: tx('He encontrado {{count}} tareas. La lista completa está en la conversación.', { count: tasks.length }) + warning, openPage: 'calendar' }
      return unchanged(state, response, 'calendar')
    }
    case 'get_notes': {
      const notes = [...state.notes].filter((note) => !note.archived).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, command.args.limit)
      if (!notes.length) return unchanged(state, tx('No hay notas activas guardadas.'), 'notes')
      return unchanged(state, tx('Notas recientes: {{notes}}.', { notes: notes.map((note) => note.title || note.content.slice(0, 50) || tx('Sin título')).join('; ') }), 'notes')
    }
    case 'read_note_id':
    case 'read_note':
    case 'search_notes': {
      const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      const stopWords = new Set(['el', 'la', 'los', 'las', 'de', 'del', 'un', 'una', 'en', 'the', 'a', 'of', 'in'])
      const query = command.type === 'read_note_id' ? '' : command.args.query
      const terms = normalize(query).match(/[\p{L}\p{N}]+/gu)?.filter(word => !stopWords.has(word)) ?? []
      if (command.type !== 'read_note_id' && !terms.length) return unchanged(state, tx('Indica qué quieres buscar en tus notas.'))
      const matches = state.notes.filter(note => !note.archived && (command.type === 'read_note_id' ? note.id === command.args.id : terms.every(term => normalize(`${note.title} ${note.content}`).includes(term)))).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      if (!matches.length) return unchanged(state, command.type === 'read_note_id' ? tx('La nota seleccionada ya no está disponible.') : tx('No he encontrado notas que coincidan con «{{query}}».', { query }), 'notes')
      const candidates = matches.slice(0, 5).map(note => ({ id: note.id, title: note.title || tx('Sin título') }))
      if (command.type === 'read_note' || command.type === 'read_note_id') {
        if (matches.length > 1) return { ...unchanged(state, tx('He encontrado varias notas: {{notes}}. Indica un título más concreto.', { notes: candidates.map(note => note.title).join('; ') }) + (matches.length > candidates.length ? ` ${tx('Hay más coincidencias; afina la búsqueda para encontrarlas.')}` : ''), 'notes'), noteCandidates: candidates }
        const note = matches[0]
        if (note.type === 'drawing') return unchanged(state, tx('La nota «{{title}}» es un dibujo y no puedo leer su contenido.', { title: note.title || tx('Sin título') }), 'notes')
        const content = note.type === 'list' ? parseNoteList(note.content).map(item => item.text).join('; ') : note.content
        if (!content.trim()) return unchanged(state, tx('La nota «{{title}}» está vacía.', { title: note.title || tx('Sin título') }), 'notes')
        return unchanged(state, tx('Nota «{{title}}»: {{content}}', { title: note.title || tx('Sin título'), content }), 'notes')
      }
      const titles = matches.slice(0, command.args.limit).map(note => note.title || tx('Sin título')).join('; ')
      return { ...unchanged(state, tx(matches.length === 1 ? 'He encontrado una nota: {{notes}}.' : 'He encontrado {{count}} notas. Mostrando: {{notes}}.', { count: matches.length, notes: titles }) + (matches.length > command.args.limit ? ` ${tx('Hay más coincidencias; afina la búsqueda para encontrarlas.')}` : ''), 'notes'), noteCandidates: candidates }
    }
    case 'get_clock_status': {
      const sections: string[] = []
      if (command.args.include !== 'timers') {
        const alarms = [...state.alarms].sort((a, b) => a.time.localeCompare(b.time))
        if (!alarms.length) sections.push(tx('No tienes alarmas configuradas.'))
        else for (const alarm of alarms) {
          const repetition = alarmDaysText(alarm.weekdays, language)
          sections.push(tx(alarm.enabled ? 'Alarma «{{name}}» a las {{time}}, {{days}}; está activada.' : 'Alarma «{{name}}» a las {{time}}, {{days}}; está desactivada.', { name: alarm.label, time: alarm.time, days: repetition }))
        }
      }
      if (command.args.include !== 'alarms') {
        if (!state.timers.length) sections.push(tx('No tienes temporizadores configurados.'))
        else for (const timer of state.timers) {
          const remaining = timer.endsAt ? Math.max(0, Math.ceil((new Date(timer.endsAt).getTime() - now.getTime()) / 1_000)) : timer.remainingSeconds
          if (!Number.isFinite(remaining)) sections.push(tx('No puedo determinar el estado del temporizador «{{name}}».', { name: timer.label }))
          else if (remaining <= 0) sections.push(tx('El temporizador «{{name}}» ha terminado.', { name: timer.label }))
          else sections.push(tx(timer.endsAt ? 'Al temporizador «{{name}}» le quedan {{duration}}.' : 'El temporizador «{{name}}» está pausado con {{duration}} restantes.', { name: timer.label, duration: formatTimerDuration(remaining, language) }))
        }
      }
      const response = sections.join('\n')
      if (response.length > 2_000) return { state, response, spokenResponse: tx('La lista completa está en la conversación.'), openPage: 'clock' }
      return unchanged(state, response, 'clock')
    }
    case 'get_local_help':
      return unchanged(state, helpForTopic(command.args.topic, language))
    case 'get_user_name': {
      const name = state.preferences.userName.trim()
      return unchanged(state, name ? tx('Te llamas {{name}}.', { name }) : tx('Aún no sé cómo te llamas. Puedes escribir tu nombre en Ajustes, en «Nombre e idioma».'))
    }
    case 'read_list':
      return unchanged(state, readList(state, command.args.list, language, tx), 'notes')
    case 'delete_calendar_item':
    case 'move_calendar_item':
    case 'archive_note':
    case 'update_alarm':
    case 'update_timer':
    case 'update_list':
      return applyChange(state, command, environment, tx, language)
    case 'request_item_change':
    case 'request_alarm_change':
    case 'request_timer_change':
    case 'request_list_change':
    case 'request_note_rename':
    case 'request_event_change':
    case 'request_task_change':
      throw new Error(tx('Primero hay que identificar la tarea.'))
    case 'rename_local_note': {
      const note = state.notes.find(item => item.id === command.args.id)
      if (!note || note.archived || JSON.stringify(note) !== command.args.expected) throw new Error(tx('La nota ha cambiado o ya no está disponible. Vuelve a pedir el cambio.'))
      const updated = { ...note, title: command.args.newTitle, updatedAt: now.toISOString() }
      return { state: { ...state, notes: state.notes.map(item => item.id === note.id ? updated : item) }, response: tx('Nota «{{title}}» actualizada.', { title: updated.title }), openPage: 'notes' }
    }
    case 'update_local_event': {
      const event = state.calendarEvents.find(item => item.id === command.args.id)
      if (!event || event.source !== 'local' || event.type !== 'event' || event.recurrence !== 'none' || JSON.stringify(event) !== command.args.expected) throw new Error(tx('El evento ha cambiado o ya no está disponible. Vuelve a pedir el cambio.'))
      const updated = { ...event, title: command.args.newTitle, updatedAt: now.toISOString() }
      return { state: { ...state, calendarEvents: state.calendarEvents.map(item => item.id === event.id ? updated : item) }, response: tx('Evento «{{title}}» actualizado.', { title: updated.title }), openPage: 'calendar' }
    }
    case 'update_local_task': {
      const task = state.calendarEvents.find(item => item.id === command.args.id)
      if (!task || task.source !== 'local' || task.type !== 'task' || task.recurrence !== 'none' || JSON.stringify(task) !== command.args.expected) throw new Error(tx('La tarea ha cambiado o ya no está disponible. Vuelve a pedir el cambio.'))
      const updated = { ...task, ...(command.args.action === 'complete' ? { completed: true } : { title: command.args.newTitle }), updatedAt: now.toISOString() }
      return { state: { ...state, calendarEvents: state.calendarEvents.map(item => item.id === task.id ? updated : item) }, response: tx('Tarea «{{title}}» actualizada.', { title: updated.title }), openPage: 'calendar' }
    }
    case 'create_birthday': {
      const timestamp = now.toISOString()
      const birthday: DashboardState['calendarEvents'][number] = {
        id: createId(), source: 'local', accountId: null, calendarId: null, externalId: null, externalVersion: null,
        syncStatus: 'local', type: 'birthday', recurrence: 'yearly', completed: false,
        title: command.args.title, date: command.args.date, endDate: command.args.date, startTime: '00:00', endTime: '23:59',
        allDay: true, timeZone: command.args.timeZone, location: '', notes: '', color: 'mint', reminders: [], createdAt: timestamp, updatedAt: timestamp,
      }
      return { state: { ...state, calendarEvents: [...state.calendarEvents, birthday] }, response: tx('Cumpleaños «{{title}}» guardado para {{date}}. Se repite cada año.', { title: birthday.title, date: assistantDateText(birthday.date, now, birthday.timeZone, language) }), openPage: 'calendar' }
    }
    case 'create_event': {
      const timestamp = now.toISOString()
      const event: DashboardState['calendarEvents'][number] = {
        id: createId(), source: 'local', accountId: null, calendarId: null,
        externalId: null, externalVersion: null, syncStatus: 'local', type: 'event', recurrence: 'none', completed: false,
        title: command.args.title, date: command.args.date, endDate: command.args.date,
        startTime: command.args.startTime, endTime: command.args.endTime, allDay: false, timeZone: command.args.timeZone,
        location: '', notes: '', color: 'mint', reminders: [], createdAt: timestamp, updatedAt: timestamp,
      }
      const targets = command.args.sendTo ?? []
      const created = tx('Evento «{{title}}» creado en el calendario local para {{date}}, de {{start}} a {{end}}.', { title: event.title, date: assistantDateText(event.date, now, event.timeZone, language), start: event.startTime, end: event.endTime })
      return { state: { ...state, calendarEvents: [...state.calendarEvents, withPublishTargets(event, targets)] }, response: targets.length ? `${created} ${tx('Se enviará a {{name}}.', { name: providerNames(targets, language) })}` : created, openPage: 'calendar' }
    }
    case 'create_task_reminder':
    case 'create_task': {
      const timestamp = now.toISOString()
      const timed = command.type === 'create_task_reminder'
      const time = timed ? command.args.time : '00:00'
      const reminder = timed ? taskReminderTime(command.args.date, time, timed ? command.args.reminderMinutesBefore : undefined) : null
      if (reminder && new Date(`${reminder.date}T${reminder.time}:00`).getTime() <= now.getTime()) throw new Error(tx('La hora del aviso ya ha pasado. Elige una hora posterior.'))
      const task: DashboardState['calendarEvents'][number] = {
        id: createId(), source: 'local', accountId: null, calendarId: null,
        externalId: null, externalVersion: null, syncStatus: 'local',
        type: 'task', recurrence: 'none', completed: false,
        title: command.args.title, date: command.args.date, endDate: command.args.date,
        startTime: time, endTime: timed ? time : '23:59', allDay: !timed, timeZone: command.args.timeZone,
        location: '', notes: '', color: 'mint', reminders: reminder ? [{ id: createId(), ...reminder }] : [], createdAt: timestamp, updatedAt: timestamp,
      }
      return { state: { ...state, calendarEvents: [...state.calendarEvents, task] }, response: reminder ? tx('Tarea «{{title}}» creada para {{date}} a las {{time}}. Aviso configurado {{duration}} antes, a las {{reminder}}.', { title: task.title, date: assistantDateText(task.date, now, task.timeZone, language), time, duration: formatTimerDuration((timed ? command.args.reminderMinutesBefore ?? 60 : 60) * 60, language), reminder: reminder.time }) : tx('Tarea «{{title}}» creada en el calendario local para {{date}}.', { title: task.title, date: assistantDateText(task.date, now, task.timeZone, language) }), openPage: 'calendar' }
    }
    case 'create_note': {
      const timestamp = now.toISOString()
      const note: Note = {
        id: createId(),
        type: 'text',
        title: command.args.title,
        content: command.args.content,
        drawing: [],
        drawingPosition: 'below',
        drawingVisible: true,
        color: 'coral',
        pinned: false,
        reminderAt: command.args.reminderAt,
        archived: false,
        createdAt: timestamp,
        updatedAt: timestamp,
      }
      return { state: { ...state, notes: [note, ...state.notes] }, response: tx('Nota «{{title}}» creada.', { title: note.title }), openPage: 'notes' }
    }
    case 'create_alarm': {
      const at = new Date(command.args.at)
      const alarm = {
        id: createId(),
        label: command.args.label,
        time: `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`,
        enabled: true,
        weekdays: command.args.repeatDays as AlarmWeekday[],
        soundName: DEFAULT_ALARM_SOUND.name,
        soundUri: null,
        createdAt: now.toISOString(),
      }
      return { state: { ...state, alarms: [...state.alarms, alarm] }, response: alarm.weekdays.length === 7 ? tx('Alarma diaria creada a las {{time}}.', { time: alarm.time }) : tx('Alarma creada a las {{time}}: {{days}}.', { time: alarm.time, days: alarmDaysText(alarm.weekdays, language) }), openPage: 'clock' }
    }
    case 'start_timer': {
      const endsAt = new Date(now.getTime() + command.args.durationSeconds * 1_000).toISOString()
      const timer = {
        id: createId(),
        label: command.args.label,
        durationSeconds: command.args.durationSeconds,
        remainingSeconds: command.args.durationSeconds,
        endsAt,
        soundName: DEFAULT_ALARM_SOUND.name,
        soundUri: null,
        createdAt: now.toISOString(),
      }
      return { state: { ...state, timers: [...state.timers, timer] }, response: tx('Temporizador iniciado durante {{duration}}.', { duration: formatTimerDuration(command.args.durationSeconds, language) }), openPage: 'clock' }
    }
  }
}

export function assistantCommandSummary(command: AssistantCommand, language?: SupportedLanguage, now = new Date()) {
  const tx = translateFor(language)
  switch (command.type) {
    case 'delete_calendar_item':
    case 'move_calendar_item':
    case 'archive_note':
    case 'update_alarm':
    case 'update_timer':
    case 'update_list':
      return changeSummary(command, tx, now, language)
    case 'rename_local_note':
      return { title: tx('Cambiar nombre de nota'), details: [tx('Título: {{value}}', { value: command.args.title }), tx('Nuevo título: {{value}}', { value: command.args.newTitle })] }
    case 'update_local_event':
      return { title: tx('Cambiar nombre de evento'), details: [tx('Título: {{value}}', { value: command.args.title }), tx('Fecha: {{value}}', { value: assistantDateText(command.args.date, now, command.args.timeZone, language) }), tx('Nuevo título: {{value}}', { value: command.args.newTitle }), tx('Destino: calendario local')] }
    case 'update_local_task':
      return { title: tx(command.args.action === 'complete' ? 'Completar tarea' : 'Cambiar nombre de tarea'), details: [tx('Título: {{value}}', { value: command.args.title }), tx('Fecha: {{value}}', { value: assistantDateText(command.args.date, now, command.args.timeZone, language) }), ...(command.args.action === 'rename' ? [tx('Nuevo título: {{value}}', { value: command.args.newTitle })] : []), tx('Destino: calendario local')] }
    case 'create_birthday':
      return { title: tx('Crear cumpleaños'), details: [tx('Título: {{value}}', { value: command.args.title }), tx('Fecha: {{value}}', { value: assistantDateText(command.args.date, now, command.args.timeZone, language) }), tx('Se repite cada año'), tx('Todo el día · sin aviso'), tx('Destino: calendario local')] }
    case 'create_event':
      return { title: tx(command.args.sendTo?.length ? 'Crear evento' : 'Crear evento local'), details: [tx('Título: {{value}}', { value: command.args.title }), tx('Fecha: {{value}}', { value: assistantDateText(command.args.date, now, command.args.timeZone, language) }), tx('Inicio: {{value}}', { value: command.args.startTime }), tx('Fin: {{value}}', { value: command.args.endTime }), tx('Sin aviso'), command.args.sendTo?.length ? tx('Destino: {{name}}', { name: providerNames(command.args.sendTo, language) }) : tx('Destino: calendario local')] }
    case 'create_task_reminder': {
      return { title: tx('Crear tarea local'), details: [tx('Título: {{value}}', { value: command.args.title }), tx('Fecha: {{value}}', { value: assistantDateText(command.args.date, now, command.args.timeZone, language) }), tx('Hora: {{value}}', { value: command.args.time }), tx('Aviso: {{duration}} antes', { duration: formatTimerDuration((command.args.reminderMinutesBefore ?? 60) * 60, language) }), tx('Destino: calendario local')] }
    }
    case 'create_task':
      return { title: tx('Crear tarea local'), details: [tx('Título: {{value}}', { value: command.args.title }), tx('Fecha: {{value}}', { value: assistantDateText(command.args.date, now, command.args.timeZone, language) }), tx('Todo el día · sin aviso'), tx('Destino: calendario local')] }
    case 'create_note':
      return { title: tx('Crear nota'), details: [tx('Título: {{value}}', { value: command.args.title }), tx('Contenido: {{value}}', { value: command.args.content }), command.args.reminderAt ? tx('Aviso: {{value}}', { value: formatDateTime(command.args.reminderAt, language) }) : tx('Sin aviso')] }
    case 'create_alarm':
      return { title: tx(command.args.repeatDays.length === 7 ? 'Crear alarma diaria' : 'Crear alarma'), details: [...(command.args.repeatDays.length === 7 ? [] : [tx('Días: {{value}}', { value: alarmDaysText(command.args.repeatDays, language) })]), tx('Hora: {{value}}', { value: formatDateTime(command.args.at, language).split(', ').at(-1) ?? command.args.at }), tx('Etiqueta: {{value}}', { value: command.args.label })] }
    case 'start_timer':
      return { title: tx('Iniciar temporizador'), details: [tx('Duración: {{value}}', { value: formatTimerDuration(command.args.durationSeconds, language) }), tx('Etiqueta: {{value}}', { value: command.args.label })] }
    default:
      return { title: tx('Consulta'), details: [] }
  }
}

export function assistantTodayKey(now: Date) {
  return toLocalDateKey(now)
}
