import { DEFAULT_WIDGETS, readWidgets, type DashboardWidget } from './widgetLayout'
import type { WeatherLocation } from './weather'
import type { SupportedLanguage } from './i18n'
import { readClockWidgetStyle, type ClockWidgetStyle } from './clockStyles'

export type DashboardPageId = 'dashboard' | 'assistant' | 'calendar' | 'clock' | 'weather' | 'notes' | 'gallery'

export type DashboardPageKind = 'grid' | 'fullscreen'

export type DashboardThemeId = 'original' | 'warm' | 'amoled' | 'retro' | 'glass' | 'nordic' | 'swiss' | 'plum' | 'monochrome' | 'brutalist'

export type PageNavigationStyle = 'dock' | 'labels' | 'segmented' | 'minimal'

export type PageNavigationPosition = 'bottom' | 'top' | 'left' | 'right'

export type AssistantVoiceProfile = 'es_female' | 'es_male' | 'en_female' | 'en_male'

export interface DashboardThemeDefinition {
  id: DashboardThemeId
  label: string
  detail: string
}

export interface DashboardPageDefinition {
  id: DashboardPageId
  kind: DashboardPageKind
  label: string
}

export const MAX_USER_NAME_LENGTH = 40

export interface DashboardPreferences {
  /** Nombre con el que saluda la app; vacío si no se ha indicado. */
  userName: string
  /** Falso solo en una instalación nueva o tras dejar la app de cero. */
  onboardingCompleted: boolean
  language: SupportedLanguage
  clockWidgetStyle: ClockWidgetStyle
  themeId: DashboardThemeId
  navigationSeconds: number
  pageNavigationStyle: PageNavigationStyle
  pageNavigationPosition: PageNavigationPosition
  showPageNavigationLabels: boolean
  enabledPageIds: DashboardPageId[]
  autoBrightness: boolean
  brightness: number
  alarmVolume: number
  mediaVolume: number
  interactionSoundsEnabled: boolean
  autoRotate: boolean
  keepScreenAwake: boolean
  screenTimeoutSeconds: number
  hideCompletedCalendarTasks: boolean
  showUpcomingCalendarHolidays: boolean
  screensaverEnabled: boolean
  screensaverDelaySeconds: number
  nightModeEnabled: boolean
  nightModeStart: string
  nightModeEnd: string
  nightBrightness: number
  nightAlarmVolume: number
  nightMediaVolume: number
  assistantEnabled: boolean
  assistantVoiceEnabled: boolean
  assistantWakeWordEnabled: boolean
  assistantReadAloud: boolean
  assistantSpeechVoice: string
  assistantVoiceProfile: AssistantVoiceProfile
  assistantVoiceAssignments: Record<AssistantVoiceProfile, string>
  assistantLanguage: SupportedLanguage
  assistantVoices: Record<SupportedLanguage, string>
}

export type NoteColor = 'coral' | 'violet' | 'mint' | 'sun'
export type NoteType = 'text' | 'drawing' | 'list'
export type AlarmWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7

export interface NoteDrawingPoint {
  x: number
  y: number
}

export interface NoteDrawingStroke {
  color: string
  width: number
  points: NoteDrawingPoint[]
}

export const EVERY_ALARM_WEEKDAY: AlarmWeekday[] = [1, 2, 3, 4, 5, 6, 7]

export interface Note {
  id: string
  type: NoteType
  title: string
  content: string
  drawing: NoteDrawingStroke[]
  drawingPosition: 'above' | 'below'
  drawingVisible: boolean
  color: NoteColor
  pinned: boolean
  reminderAt: string | null
  archived: boolean
  createdAt: string
  updatedAt: string
}

export interface Alarm {
  id: string
  label: string
  time: string
  enabled: boolean
  weekdays: AlarmWeekday[]
  soundName: string
  soundUri: string | null
  createdAt: string
}

export interface Timer {
  id: string
  label: string
  durationSeconds: number
  remainingSeconds: number
  endsAt: string | null
  soundName: string
  soundUri: string | null
  createdAt: string
}

export interface StopwatchState {
  elapsedMilliseconds: number
  startedAt: string | null
}

export type CalendarEventColor = 'blue' | 'mint' | 'coral' | 'sun'
export type CalendarEventType = 'event' | 'task' | 'birthday'
export type CalendarEventRecurrence = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly'
export type NativeCalendarEventCategory = 'holiday' | 'observance' | 'clock-change'

export interface CalendarEventReminder {
  id: string
  date: string
  time: string
}

export interface CalendarEventCopy {
  provider: import('./calendarSync/contracts').CalendarProviderId
  accountId: string | null
  calendarId: string | null
}

export interface CalendarEvent {
  id: string
  /** Cuentas a las que falta enviar un evento local. */
  sendTo?: import('./calendarSync/contracts').CalendarProviderId[]
  sendError?: string
  /** Solo en pantalla, nunca se guardan: ver joinCalendarCopies. */
  copies?: CalendarEventCopy[]
  pendingCopy?: { eventId: string; providers: import('./calendarSync/contracts').CalendarProviderId[]; error: string | null }
  source: import('./calendarSync/contracts').CalendarSource
  nativeCategory?: NativeCalendarEventCategory
  isHoliday?: boolean
  accountId: string | null
  calendarId: string | null
  externalId: string | null
  externalVersion: string | null
  syncStatus: import('./calendarSync/contracts').CalendarEventSyncStatus
  type: CalendarEventType
  recurrence: CalendarEventRecurrence
  completed: boolean
  title: string
  date: string
  endDate: string
  startTime: string
  endTime: string
  allDay: boolean
  timeZone: string
  location: string
  notes: string
  color: CalendarEventColor
  reminders: CalendarEventReminder[]
  createdAt: string
  updatedAt: string
}

export interface GalleryPhoto {
  id: string
  name: string
  uri: string
  createdAt: string
  deletedAt: string | null
}

export interface DashboardState {
  notes: Note[]
  alarms: Alarm[]
  timers: Timer[]
  stopwatch: StopwatchState
  calendarEvents: CalendarEvent[]
  calendarAccounts: import('./calendarSync/contracts').CalendarAccount[]
  externalCalendars: import('./calendarSync/contracts').SyncedCalendar[]
  calendarOutbox: import('./calendarSync/contracts').CalendarOutboxEntry[]
  galleryPhotos: GalleryPhoto[]
  weatherLocations: WeatherLocation[]
  homeWeatherLocationId: string | null
  selectedWeatherLocationId: string | null
  widgets: DashboardWidget[]
  preferences: DashboardPreferences
}

export const DASHBOARD_PAGES: DashboardPageDefinition[] = [
  { id: 'dashboard', kind: 'grid', label: 'Inicio' },
  { id: 'assistant', kind: 'fullscreen', label: 'Asistente' },
  { id: 'calendar', kind: 'fullscreen', label: 'Calendario' },
  { id: 'clock', kind: 'fullscreen', label: 'Reloj' },
  { id: 'weather', kind: 'fullscreen', label: 'Tiempo' },
  { id: 'notes', kind: 'fullscreen', label: 'Notas' },
  { id: 'gallery', kind: 'fullscreen', label: 'Galería' },
]

export const DASHBOARD_THEMES: DashboardThemeDefinition[] = [
  { id: 'warm', label: 'Cálido', detail: 'Papel y terracota' },
  { id: 'amoled', label: 'AMOLED', detail: 'Instrumentos nocturnos' },
  { id: 'retro', label: 'Retro', detail: 'Estudio de los setenta' },
  { id: 'glass', label: 'Cristal', detail: 'Vidrio claro y luz' },
  { id: 'original', label: 'Original', detail: 'Azul en calma' },
  { id: 'nordic', label: 'Nórdico', detail: 'Claro y botánico' },
  { id: 'swiss', label: 'Suizo', detail: 'Precisión azul' },
  { id: 'plum', label: 'Ciruela', detail: 'Noche cálida, coral y oro' },
  { id: 'monochrome', label: 'Monocromo', detail: 'Tinta y papel' },
  { id: 'brutalist', label: 'Brutalista', detail: 'Bloques expresivos' },
]

export const DEFAULT_DASHBOARD_STATE: DashboardState = {
  notes: [],
  alarms: [],
  timers: [],
  stopwatch: { elapsedMilliseconds: 0, startedAt: null },
  calendarEvents: [],
  calendarAccounts: [],
  externalCalendars: [],
  calendarOutbox: [],
  galleryPhotos: [],
  weatherLocations: [],
  homeWeatherLocationId: null,
  selectedWeatherLocationId: null,
  widgets: DEFAULT_WIDGETS,
  preferences: {
    userName: '',
    onboardingCompleted: false,
    language: 'es',
    clockWidgetStyle: 'digital',
    themeId: 'original',
    navigationSeconds: 5,
    pageNavigationStyle: 'dock',
    pageNavigationPosition: 'bottom',
    showPageNavigationLabels: false,
    enabledPageIds: DASHBOARD_PAGES.map((page) => page.id),
    autoBrightness: false,
    brightness: 75,
    alarmVolume: 80,
    mediaVolume: 60,
    interactionSoundsEnabled: true,
    autoRotate: true,
    keepScreenAwake: true,
    screenTimeoutSeconds: 60,
    hideCompletedCalendarTasks: false,
    showUpcomingCalendarHolidays: true,
    screensaverEnabled: true,
    screensaverDelaySeconds: 180,
    nightModeEnabled: true,
    nightModeStart: '22:30',
    nightModeEnd: '07:00',
    nightBrightness: 5,
    nightAlarmVolume: 30,
    nightMediaVolume: 12,
    assistantEnabled: true,
    assistantVoiceEnabled: true,
    assistantWakeWordEnabled: false,
    assistantReadAloud: false,
    assistantSpeechVoice: '',
    assistantVoiceProfile: 'es_female',
    assistantVoiceAssignments: { es_female: '', es_male: '', en_female: '', en_male: '' },
    assistantLanguage: 'es',
    assistantVoices: { es: '', en: '' },
  },
}

const STORAGE_KEY = 'pablo-tablet.dashboard.v17'
const PREVIOUS_STORAGE_KEYS = [
  'pablo-tablet.dashboard.v16',
  'pablo-tablet.dashboard.v15',
  'pablo-tablet.dashboard.v14',
  'pablo-tablet.dashboard.v13',
  'pablo-tablet.dashboard.v12',
  'pablo-tablet.dashboard.v11',
  'pablo-tablet.dashboard.v10',
  'pablo-tablet.dashboard.v9',
  'pablo-tablet.dashboard.v8',
  'pablo-tablet.dashboard.v7',
  'pablo-tablet.dashboard.v6',
  'pablo-tablet.dashboard.v5',
  'pablo-tablet.dashboard.v4',
  'pablo-tablet.dashboard.v3',
  'pablo-tablet.dashboard.v2',
  'pablo-tablet.dashboard.v1',
] as const
const NAVIGATION_OPTIONS = new Set([3, 5, 8])
const PAGE_NAVIGATION_STYLES = new Set<PageNavigationStyle>(['dock', 'labels', 'segmented', 'minimal'])
const PAGE_NAVIGATION_POSITIONS = new Set<PageNavigationPosition>(['bottom', 'top', 'left', 'right'])

function readTime(value: unknown, fallback: string) {
  if (typeof value !== 'string') return fallback
  const match = /^(\d{2}):(\d{2})$/.exec(value)
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return fallback
  return value
}

function isPageId(value: unknown): value is DashboardPageId {
  return DASHBOARD_PAGES.some((page) => page.id === value)
}

function isThemeId(value: unknown): value is DashboardThemeId {
  return DASHBOARD_THEMES.some((theme) => theme.id === value)
}

/** Ciruela sustituyó a Mediterráneo: quien lo tenía elegido conserva el octavo tema. */
function readThemeId(value: unknown): DashboardThemeId {
  if (value === 'mediterranean') return 'plum'
  return isThemeId(value) ? value : DEFAULT_DASHBOARD_STATE.preferences.themeId
}

function readNoteColor(value: unknown): NoteColor {
  if (value === 'violet' || value === 'mint' || value === 'sun' || value === 'coral') return value
  if (value === 'blue') return 'violet'
  if (value === 'green') return 'mint'
  if (value === 'amber') return 'sun'
  return 'coral'
}

function readNotes(value: unknown): Note[] {
  if (!Array.isArray(value)) return []

  return value.flatMap((item): Note[] => {
    if (!item || typeof item !== 'object') return []
    const note = item as Partial<Note>
    if (typeof note.id !== 'string') return []
    const now = new Date().toISOString()
    const drawing = Array.isArray(note.drawing) ? note.drawing.flatMap((candidate): NoteDrawingStroke[] => {
      if (!candidate || typeof candidate !== 'object') return []
      const stroke = candidate as Partial<NoteDrawingStroke>
      const points = Array.isArray(stroke.points) ? stroke.points.flatMap((candidatePoint): NoteDrawingPoint[] => {
        if (!candidatePoint || typeof candidatePoint !== 'object') return []
        const point = candidatePoint as Partial<NoteDrawingPoint>
        if (typeof point.x !== 'number' || !Number.isFinite(point.x) || typeof point.y !== 'number' || !Number.isFinite(point.y)) return []
        return [{ x: Math.min(1000, Math.max(0, point.x)), y: Math.min(600, Math.max(0, point.y)) }]
      }) : []
      if (points.length === 0) return []
      return [{
        color: typeof stroke.color === 'string' && /^#[0-9a-f]{6}$/i.test(stroke.color) ? stroke.color : '#f4f7ff',
        width: typeof stroke.width === 'number' && Number.isFinite(stroke.width) ? Math.min(24, Math.max(2, stroke.width)) : 6,
        points,
      }]
    }) : []
    const content = typeof note.content === 'string' ? note.content.slice(0, 2000) : ''
    const type: NoteType = note.type === 'drawing' || drawing.length > 0 ? 'drawing' : note.type === 'list' ? 'list' : 'text'
    const title = typeof note.title === 'string' ? note.title.slice(0, 80) : ''
    const splitLegacyNote = type === 'drawing' && content.trim().length > 0
    const normalized: Note = {
      id: note.id,
      type,
      title,
      content: splitLegacyNote ? '' : content,
      drawing,
      drawingPosition: note.drawingPosition === 'above' ? 'above' : 'below',
      drawingVisible: typeof note.drawingVisible === 'boolean' ? note.drawingVisible : true,
      color: readNoteColor(note.color),
      pinned: Boolean(note.pinned),
      reminderAt: typeof note.reminderAt === 'string' ? note.reminderAt : null,
      archived: Boolean(note.archived),
      createdAt: typeof note.createdAt === 'string' ? note.createdAt : now,
      updatedAt: typeof note.updatedAt === 'string' ? note.updatedAt : now,
    }
    if (!splitLegacyNote) return [normalized]
    return [
      normalized,
      {
        ...normalized,
        id: `${note.id}-text`,
        type: 'text',
        title: `${title || 'Nota'} · texto`.slice(0, 80),
        content,
        drawing: [],
        drawingVisible: false,
        pinned: false,
      },
    ]
  })
}

function readAlarms(value: unknown): Alarm[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item): Alarm[] => {
    if (!item || typeof item !== 'object') return []
    const alarm = item as Partial<Alarm>
    if (typeof alarm.id !== 'string') return []
    if (typeof alarm.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(alarm.time)) return []
    const weekdays = Array.isArray(alarm.weekdays)
      ? [...new Set(alarm.weekdays.filter((day): day is AlarmWeekday => typeof day === 'number' && Number.isInteger(day) && day >= 1 && day <= 7))].sort((a, b) => a - b)
      : EVERY_ALARM_WEEKDAY
    return [{
      id: alarm.id,
      label: typeof alarm.label === 'string' ? alarm.label.slice(0, 60) : 'Alarma',
      time: alarm.time,
      enabled: alarm.enabled !== false,
      weekdays: weekdays.length > 0 ? weekdays : EVERY_ALARM_WEEKDAY,
      soundName: typeof alarm.soundName === 'string' ? alarm.soundName.slice(0, 80) : 'Sonido predeterminado',
      soundUri: typeof alarm.soundUri === 'string' ? alarm.soundUri : null,
      createdAt: typeof alarm.createdAt === 'string' ? alarm.createdAt : new Date().toISOString(),
    }]
  })
}

function readTimers(value: unknown): Timer[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item): Timer[] => {
    if (!item || typeof item !== 'object') return []
    const timer = item as Partial<Timer>
    if (typeof timer.id !== 'string') return []
    const durationSeconds = timer.durationSeconds
    const remainingSeconds = timer.remainingSeconds
    if (typeof durationSeconds !== 'number' || typeof remainingSeconds !== 'number' || !Number.isInteger(durationSeconds) || !Number.isInteger(remainingSeconds) || durationSeconds < 1 || remainingSeconds < 0) return []
    return [{
      id: timer.id,
      label: typeof timer.label === 'string' ? timer.label.slice(0, 60) : 'Temporizador',
      durationSeconds,
      remainingSeconds: Math.min(remainingSeconds, durationSeconds),
      endsAt: typeof timer.endsAt === 'string' ? timer.endsAt : null,
      soundName: typeof timer.soundName === 'string' ? timer.soundName.slice(0, 80) : 'Sonido predeterminado',
      soundUri: typeof timer.soundUri === 'string' ? timer.soundUri : null,
      createdAt: typeof timer.createdAt === 'string' ? timer.createdAt : new Date().toISOString(),
    }]
  })
}

function readStopwatch(value: unknown): StopwatchState {
  if (!value || typeof value !== 'object') return { ...DEFAULT_DASHBOARD_STATE.stopwatch }
  const stopwatch = value as Partial<StopwatchState>
  return {
    elapsedMilliseconds: typeof stopwatch.elapsedMilliseconds === 'number' && Number.isFinite(stopwatch.elapsedMilliseconds) && stopwatch.elapsedMilliseconds >= 0 ? stopwatch.elapsedMilliseconds : 0,
    startedAt: typeof stopwatch.startedAt === 'string' && !Number.isNaN(new Date(stopwatch.startedAt).getTime()) ? stopwatch.startedAt : null,
  }
}

function readCalendarEvents(value: unknown): CalendarEvent[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item): CalendarEvent[] => {
    if (!item || typeof item !== 'object') return []
    const event = item as Partial<CalendarEvent>
    if (typeof event.id !== 'string' || typeof event.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(event.date)) return []
    if (typeof event.startTime !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(event.startTime)) return []
    if (typeof event.endTime !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(event.endTime)) return []
    const color: CalendarEventColor = event.color === 'mint' || event.color === 'coral' || event.color === 'sun' ? event.color : 'blue'
    const type: CalendarEventType = event.type === 'task' || event.type === 'birthday' ? event.type : 'event'
    const recurrence: CalendarEventRecurrence = event.recurrence === 'daily' || event.recurrence === 'weekly' || event.recurrence === 'monthly' || event.recurrence === 'yearly' ? event.recurrence : 'none'
    const storedEndDate = typeof event.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(event.endDate) ? event.endDate : event.date
    const endDate = storedEndDate < event.date ? event.date : storedEndDate
    const source = event.source === 'google' || event.source === 'outlook' ? event.source : 'local'
    const syncStatus = source === 'local'
      ? 'local'
      : event.syncStatus === 'pending-create' || event.syncStatus === 'pending-update' || event.syncStatus === 'pending-delete' || event.syncStatus === 'conflict' || event.syncStatus === 'error'
        ? event.syncStatus
        : 'synced'
    const reminders = Array.isArray(event.reminders) ? event.reminders.flatMap((value): CalendarEventReminder[] => {
      if (!value || typeof value !== 'object') return []
      const reminder = value as Partial<CalendarEventReminder>
      if (typeof reminder.id !== 'string' || typeof reminder.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(reminder.date)) return []
      if (typeof reminder.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(reminder.time)) return []
      return [{ id: reminder.id, date: reminder.date, time: reminder.time }]
    }) : []
    const sendTo = source === 'local' && type === 'event' && Array.isArray(event.sendTo)
      ? (['google', 'outlook'] as const).filter((provider) => event.sendTo?.includes(provider))
      : []
    return [{
      id: event.id,
      ...(sendTo.length > 0 ? { sendTo, ...(typeof event.sendError === 'string' ? { sendError: event.sendError.slice(0, 500) } : {}) } : {}),
      source,
      accountId: source !== 'local' && typeof event.accountId === 'string' ? event.accountId : null,
      calendarId: source !== 'local' && typeof event.calendarId === 'string' ? event.calendarId : null,
      externalId: source !== 'local' && typeof event.externalId === 'string' ? event.externalId : null,
      externalVersion: source !== 'local' && typeof event.externalVersion === 'string' ? event.externalVersion : null,
      syncStatus,
      type,
      recurrence,
      completed: type === 'task' && Boolean(event.completed),
      title: typeof event.title === 'string' ? event.title.slice(0, 80) : 'Evento',
      date: event.date,
      endDate,
      startTime: event.startTime,
      endTime: event.endTime,
      allDay: Boolean(event.allDay),
      isHoliday: Boolean(event.isHoliday),
      timeZone: typeof event.timeZone === 'string' && event.timeZone ? event.timeZone.slice(0, 100) : Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid',
      location: typeof event.location === 'string' ? event.location.slice(0, 100) : '',
      notes: typeof event.notes === 'string' ? event.notes.slice(0, 500) : '',
      color,
      reminders,
      createdAt: typeof event.createdAt === 'string' ? event.createdAt : new Date().toISOString(),
      updatedAt: typeof event.updatedAt === 'string'
        ? event.updatedAt
        : typeof event.createdAt === 'string'
          ? event.createdAt
          : new Date().toISOString(),
    }]
  })
}

function readCalendarAccounts(value: unknown): import('./calendarSync/contracts').CalendarAccount[] {
  if (!Array.isArray(value)) return []
  const seenProviders = new Set<string>()
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const account = item as Partial<import('./calendarSync/contracts').CalendarAccount>
    if (typeof account.id !== 'string' || (account.provider !== 'google' && account.provider !== 'outlook') || seenProviders.has(account.provider)) return []
    seenProviders.add(account.provider)
    const status = account.status === 'connecting' || account.status === 'syncing' || account.status === 'offline' || account.status === 'reauthorize' || account.status === 'error'
      ? account.status
      : 'connected'
    return [{
      id: account.id,
      provider: account.provider,
      email: typeof account.email === 'string' ? account.email.slice(0, 254) : '',
      displayName: typeof account.displayName === 'string' ? account.displayName.slice(0, 100) : '',
      status,
      enabled: account.enabled !== false,
      lastSyncedAt: typeof account.lastSyncedAt === 'string' ? account.lastSyncedAt : null,
      error: typeof account.error === 'string' ? account.error.slice(0, 500) : null,
    }]
  })
}

function readExternalCalendars(value: unknown, accounts: import('./calendarSync/contracts').CalendarAccount[]): import('./calendarSync/contracts').SyncedCalendar[] {
  if (!Array.isArray(value)) return []
  const accountIds = new Set(accounts.map((account) => account.id))
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const calendar = item as Partial<import('./calendarSync/contracts').SyncedCalendar>
    if (typeof calendar.id !== 'string' || typeof calendar.accountId !== 'string' || !accountIds.has(calendar.accountId)) return []
    if (calendar.provider !== 'google' && calendar.provider !== 'outlook') return []
    if (typeof calendar.remoteId !== 'string' || typeof calendar.name !== 'string') return []
    const color: CalendarEventColor = calendar.color === 'mint' || calendar.color === 'coral' || calendar.color === 'sun' ? calendar.color : 'blue'
    return [{ ...calendar, color, name: calendar.name.slice(0, 100), visible: calendar.visible !== false, readOnly: Boolean(calendar.readOnly) } as import('./calendarSync/contracts').SyncedCalendar]
  })
}

function readCalendarOutbox(value: unknown, accounts: import('./calendarSync/contracts').CalendarAccount[]): import('./calendarSync/contracts').CalendarOutboxEntry[] {
  if (!Array.isArray(value)) return []
  const accountIds = new Set(accounts.map((account) => account.id))
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const entry = item as Partial<import('./calendarSync/contracts').CalendarOutboxEntry>
    if (typeof entry.id !== 'string' || typeof entry.accountId !== 'string' || !accountIds.has(entry.accountId)) return []
    if ((entry.provider !== 'google' && entry.provider !== 'outlook') || (entry.operation !== 'create' && entry.operation !== 'update' && entry.operation !== 'delete')) return []
    if (typeof entry.eventId !== 'string') return []
    return [{
      id: entry.id,
      accountId: entry.accountId,
      provider: entry.provider,
      eventId: entry.eventId,
      operation: entry.operation,
      event: readCalendarEvents(entry.event ? [entry.event] : [])[0] ?? null,
      expectedVersion: typeof entry.expectedVersion === 'string' ? entry.expectedVersion : null,
      createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : new Date().toISOString(),
      attempts: typeof entry.attempts === 'number' && Number.isInteger(entry.attempts) && entry.attempts >= 0 ? entry.attempts : 0,
      lastError: typeof entry.lastError === 'string' ? entry.lastError.slice(0, 500) : null,
    }]
  })
}

function readGalleryPhotos(value: unknown): GalleryPhoto[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item): GalleryPhoto[] => {
    if (!item || typeof item !== 'object') return []
    const photo = item as Partial<GalleryPhoto>
    if (typeof photo.id !== 'string' || typeof photo.uri !== 'string' || !photo.uri) return []
    return [{
      id: photo.id,
      name: typeof photo.name === 'string' && photo.name.trim() ? photo.name.slice(0, 160) : 'Foto',
      uri: photo.uri,
      createdAt: typeof photo.createdAt === 'string' ? photo.createdAt : new Date().toISOString(),
      deletedAt: typeof photo.deletedAt === 'string' ? photo.deletedAt : null,
    }]
  })
}

function readWeatherLocations(value: unknown): WeatherLocation[] {
  if (!Array.isArray(value)) return []
  const seenIds = new Set<string>()
  return value.slice(0, 20).flatMap((item): WeatherLocation[] => {
    if (!item || typeof item !== 'object') return []
    const location = item as Partial<WeatherLocation>
    if (typeof location.id !== 'string' || seenIds.has(location.id)) return []
    if (typeof location.name !== 'string' || !location.name.trim()) return []
    if (typeof location.latitude !== 'number' || !Number.isFinite(location.latitude) || location.latitude < -90 || location.latitude > 90) return []
    if (typeof location.longitude !== 'number' || !Number.isFinite(location.longitude) || location.longitude < -180 || location.longitude > 180) return []
    seenIds.add(location.id)
    return [{
      id: location.id,
      name: location.name.slice(0, 100),
      region: typeof location.region === 'string' ? location.region.slice(0, 100) : '',
      country: typeof location.country === 'string' ? location.country.slice(0, 100) : '',
      latitude: location.latitude,
      longitude: location.longitude,
      timezone: typeof location.timezone === 'string' && location.timezone ? location.timezone.slice(0, 100) : 'auto',
    }]
  })
}

export function loadDashboardState(serializedState?: string): DashboardState {
  try {
    const storedState = serializedState === undefined
      ? [STORAGE_KEY, ...PREVIOUS_STORAGE_KEYS]
        .map((key) => ({ key, value: window.localStorage.getItem(key) }))
        .find((entry) => entry.value !== null)
      : { key: STORAGE_KEY, value: serializedState }
    const rawState = storedState?.value
    if (!rawState) return DEFAULT_DASHBOARD_STATE

    const parsed = JSON.parse(rawState) as Partial<DashboardState> & { note?: unknown }
    const parsedPreferences: Partial<DashboardPreferences> = parsed.preferences ?? {}
    const notes = readNotes(parsed.notes)
    const alarms = readAlarms(parsed.alarms)
    const timers = readTimers(parsed.timers)
    const stopwatch = readStopwatch(parsed.stopwatch)
    const calendarEvents = readCalendarEvents(parsed.calendarEvents)
    const calendarAccounts = readCalendarAccounts(parsed.calendarAccounts)
    const externalCalendars = readExternalCalendars(parsed.externalCalendars, calendarAccounts)
    const calendarOutbox = readCalendarOutbox(parsed.calendarOutbox, calendarAccounts)
    const galleryPhotos = readGalleryPhotos(parsed.galleryPhotos)
    const weatherLocations = readWeatherLocations(parsed.weatherLocations)
    const storedHomeWeatherLocationId = typeof parsed.homeWeatherLocationId === 'string' ? parsed.homeWeatherLocationId : null
    const storedSelectedWeatherLocationId = typeof parsed.selectedWeatherLocationId === 'string' ? parsed.selectedWeatherLocationId : null
    const homeWeatherLocationId = weatherLocations.some((location) => location.id === storedHomeWeatherLocationId)
      ? storedHomeWeatherLocationId
      : weatherLocations[0]?.id ?? null
    const selectedWeatherLocationId = weatherLocations.some((location) => location.id === storedSelectedWeatherLocationId)
      ? storedSelectedWeatherLocationId
      : homeWeatherLocationId
    const savedWidgets = readWidgets(parsed.widgets)
    const widgets = storedState?.key === STORAGE_KEY
      ? savedWidgets
      : DEFAULT_WIDGETS.map((fallback) => ({ ...fallback, visible: savedWidgets.find((widget) => widget.id === fallback.id)?.visible ?? true, layouts: { landscape: { ...fallback.layouts.landscape }, portrait: { ...fallback.layouts.portrait } } }))
    const parsedPageIds = Array.isArray(parsedPreferences.enabledPageIds)
      ? parsedPreferences.enabledPageIds.filter(isPageId)
      : DEFAULT_DASHBOARD_STATE.preferences.enabledPageIds
    const shouldAddWeather = storedState?.key === 'pablo-tablet.dashboard.v1'
      || storedState?.key === 'pablo-tablet.dashboard.v2'
    const pageIdsWithWeather = shouldAddWeather && !parsedPageIds.includes('weather')
      ? [...parsedPageIds, 'weather' as const]
      : parsedPageIds
    const pageIdsWithCalendar = storedState?.key !== STORAGE_KEY && !pageIdsWithWeather.includes('calendar')
      ? [...pageIdsWithWeather, 'calendar' as const]
      : pageIdsWithWeather
    const pageIdsWithGallery = storedState?.key !== STORAGE_KEY && !pageIdsWithCalendar.includes('gallery')
      ? [...pageIdsWithCalendar, 'gallery' as const]
      : pageIdsWithCalendar
    // Lumi se incorporó sin cambiar la clave v17. Su ajuste identifica los
    // estados que ya han podido desactivar explícitamente la página.
    const shouldAddAssistant = typeof parsedPreferences.assistantEnabled !== 'boolean'
    const enabledPageIds = shouldAddAssistant && !pageIdsWithGallery.includes('assistant')
      ? [...pageIdsWithGallery, 'assistant' as const]
      : pageIdsWithGallery

    return {
      notes: notes.length > 0
        ? notes
        : typeof parsed.note === 'string' && parsed.note.trim()
          ? [{
              id: 'legacy-note',
              type: 'text',
              title: 'Nota rápida',
              content: parsed.note.slice(0, 2000),
              drawing: [],
              drawingPosition: 'below',
              drawingVisible: true,
              color: 'coral',
              pinned: false,
              reminderAt: null,
              archived: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            }]
          : [],
      alarms,
      timers,
      stopwatch,
      calendarEvents,
      calendarAccounts,
      externalCalendars,
      calendarOutbox,
      galleryPhotos,
      weatherLocations,
      homeWeatherLocationId,
      selectedWeatherLocationId,
      widgets,
      preferences: {
        // Los datos anteriores a la 1.0 no tienen estos campos: conservan el saludo que ya veían y no pasan por la bienvenida.
        userName: typeof parsedPreferences.userName === 'string' ? parsedPreferences.userName.slice(0, MAX_USER_NAME_LENGTH) : 'Pablo',
        onboardingCompleted: parsedPreferences.onboardingCompleted !== false,
        language: parsedPreferences.language === 'en' ? 'en' : 'es',
        clockWidgetStyle: readClockWidgetStyle(parsedPreferences.clockWidgetStyle),
        themeId: readThemeId(parsedPreferences.themeId),
        navigationSeconds: NAVIGATION_OPTIONS.has(parsedPreferences.navigationSeconds ?? 0)
          ? parsedPreferences.navigationSeconds as number
          : DEFAULT_DASHBOARD_STATE.preferences.navigationSeconds,
        pageNavigationStyle: PAGE_NAVIGATION_STYLES.has(parsedPreferences.pageNavigationStyle as PageNavigationStyle)
          ? parsedPreferences.pageNavigationStyle as PageNavigationStyle
          : DEFAULT_DASHBOARD_STATE.preferences.pageNavigationStyle,
        pageNavigationPosition: PAGE_NAVIGATION_POSITIONS.has(parsedPreferences.pageNavigationPosition as PageNavigationPosition)
          ? parsedPreferences.pageNavigationPosition as PageNavigationPosition
          : DEFAULT_DASHBOARD_STATE.preferences.pageNavigationPosition,
        showPageNavigationLabels: typeof parsedPreferences.showPageNavigationLabels === 'boolean'
          ? parsedPreferences.showPageNavigationLabels
          : DEFAULT_DASHBOARD_STATE.preferences.showPageNavigationLabels,
        autoBrightness: typeof parsedPreferences.autoBrightness === 'boolean'
          ? parsedPreferences.autoBrightness
          : DEFAULT_DASHBOARD_STATE.preferences.autoBrightness,
        brightness: typeof parsedPreferences.brightness === 'number' && Number.isFinite(parsedPreferences.brightness)
          ? Math.min(100, Math.max(10, Math.round(parsedPreferences.brightness)))
          : DEFAULT_DASHBOARD_STATE.preferences.brightness,
        alarmVolume: typeof parsedPreferences.alarmVolume === 'number' && Number.isFinite(parsedPreferences.alarmVolume)
          ? Math.min(100, Math.max(0, Math.round(parsedPreferences.alarmVolume)))
          : DEFAULT_DASHBOARD_STATE.preferences.alarmVolume,
        mediaVolume: typeof parsedPreferences.mediaVolume === 'number' && Number.isFinite(parsedPreferences.mediaVolume)
          ? Math.min(100, Math.max(0, Math.round(parsedPreferences.mediaVolume)))
          : DEFAULT_DASHBOARD_STATE.preferences.mediaVolume,
        interactionSoundsEnabled: typeof parsedPreferences.interactionSoundsEnabled === 'boolean'
          ? parsedPreferences.interactionSoundsEnabled
          : DEFAULT_DASHBOARD_STATE.preferences.interactionSoundsEnabled,
        autoRotate: typeof parsedPreferences.autoRotate === 'boolean'
          ? parsedPreferences.autoRotate
          : DEFAULT_DASHBOARD_STATE.preferences.autoRotate,
        keepScreenAwake: typeof parsedPreferences.keepScreenAwake === 'boolean'
          ? parsedPreferences.keepScreenAwake
          : DEFAULT_DASHBOARD_STATE.preferences.keepScreenAwake,
        screenTimeoutSeconds: [30, 60, 120, 300, 600].includes(parsedPreferences.screenTimeoutSeconds ?? 0)
          ? parsedPreferences.screenTimeoutSeconds as number
          : DEFAULT_DASHBOARD_STATE.preferences.screenTimeoutSeconds,
        hideCompletedCalendarTasks: typeof parsedPreferences.hideCompletedCalendarTasks === 'boolean'
          ? parsedPreferences.hideCompletedCalendarTasks
          : DEFAULT_DASHBOARD_STATE.preferences.hideCompletedCalendarTasks,
        showUpcomingCalendarHolidays: typeof parsedPreferences.showUpcomingCalendarHolidays === 'boolean'
          ? parsedPreferences.showUpcomingCalendarHolidays
          : DEFAULT_DASHBOARD_STATE.preferences.showUpcomingCalendarHolidays,
        screensaverEnabled: typeof parsedPreferences.screensaverEnabled === 'boolean'
          ? parsedPreferences.screensaverEnabled
          : DEFAULT_DASHBOARD_STATE.preferences.screensaverEnabled,
        screensaverDelaySeconds: [30, 60, 180, 300, 600].includes(parsedPreferences.screensaverDelaySeconds ?? 0)
          ? parsedPreferences.screensaverDelaySeconds as number
          : DEFAULT_DASHBOARD_STATE.preferences.screensaverDelaySeconds,
        nightModeEnabled: typeof parsedPreferences.nightModeEnabled === 'boolean'
          ? parsedPreferences.nightModeEnabled
          : DEFAULT_DASHBOARD_STATE.preferences.nightModeEnabled,
        nightModeStart: readTime(parsedPreferences.nightModeStart, DEFAULT_DASHBOARD_STATE.preferences.nightModeStart),
        nightModeEnd: readTime(parsedPreferences.nightModeEnd, DEFAULT_DASHBOARD_STATE.preferences.nightModeEnd),
        nightBrightness: typeof parsedPreferences.nightBrightness === 'number' && Number.isFinite(parsedPreferences.nightBrightness)
          ? Math.min(30, Math.max(1, Math.round(parsedPreferences.nightBrightness)))
          : DEFAULT_DASHBOARD_STATE.preferences.nightBrightness,
        nightAlarmVolume: typeof parsedPreferences.nightAlarmVolume === 'number' && Number.isFinite(parsedPreferences.nightAlarmVolume)
          ? Math.min(100, Math.max(0, Math.round(parsedPreferences.nightAlarmVolume)))
          : DEFAULT_DASHBOARD_STATE.preferences.nightAlarmVolume,
        nightMediaVolume: typeof parsedPreferences.nightMediaVolume === 'number' && Number.isFinite(parsedPreferences.nightMediaVolume)
          ? Math.min(100, Math.max(0, Math.round(parsedPreferences.nightMediaVolume)))
          : DEFAULT_DASHBOARD_STATE.preferences.nightMediaVolume,
        assistantEnabled: typeof parsedPreferences.assistantEnabled === 'boolean'
          ? parsedPreferences.assistantEnabled
          : DEFAULT_DASHBOARD_STATE.preferences.assistantEnabled,
        assistantVoiceEnabled: typeof parsedPreferences.assistantVoiceEnabled === 'boolean'
          ? parsedPreferences.assistantVoiceEnabled
          : DEFAULT_DASHBOARD_STATE.preferences.assistantVoiceEnabled,
        assistantWakeWordEnabled: parsedPreferences.assistantWakeWordEnabled === true,
        assistantReadAloud: typeof parsedPreferences.assistantReadAloud === 'boolean'
          ? parsedPreferences.assistantReadAloud
          : DEFAULT_DASHBOARD_STATE.preferences.assistantReadAloud,
        assistantSpeechVoice: typeof parsedPreferences.assistantSpeechVoice === 'string' ? parsedPreferences.assistantSpeechVoice : '',
        assistantVoiceProfile: ['es_female', 'es_male', 'en_female', 'en_male'].includes(String(parsedPreferences.assistantVoiceProfile)) ? parsedPreferences.assistantVoiceProfile as AssistantVoiceProfile : 'es_female',
        assistantVoiceAssignments: {
          es_female: typeof parsedPreferences.assistantVoiceAssignments?.es_female === 'string' ? parsedPreferences.assistantVoiceAssignments.es_female : typeof parsedPreferences.assistantSpeechVoice === 'string' ? parsedPreferences.assistantSpeechVoice : '',
          es_male: typeof parsedPreferences.assistantVoiceAssignments?.es_male === 'string' ? parsedPreferences.assistantVoiceAssignments.es_male : '',
          en_female: typeof parsedPreferences.assistantVoiceAssignments?.en_female === 'string' ? parsedPreferences.assistantVoiceAssignments.en_female : '',
          en_male: typeof parsedPreferences.assistantVoiceAssignments?.en_male === 'string' ? parsedPreferences.assistantVoiceAssignments.en_male : '',
        },
        assistantLanguage: parsedPreferences.assistantLanguage === 'en' || (!parsedPreferences.assistantLanguage && parsedPreferences.assistantVoiceProfile?.startsWith('en_')) ? 'en' : 'es',
        assistantVoices: {
          es: typeof parsedPreferences.assistantVoices?.es === 'string' ? parsedPreferences.assistantVoices.es : (parsedPreferences.assistantVoiceProfile === 'es_male' ? parsedPreferences.assistantVoiceAssignments?.es_male : parsedPreferences.assistantVoiceAssignments?.es_female) || parsedPreferences.assistantVoiceAssignments?.es_male || parsedPreferences.assistantSpeechVoice || '',
          en: typeof parsedPreferences.assistantVoices?.en === 'string' ? parsedPreferences.assistantVoices.en : (parsedPreferences.assistantVoiceProfile === 'en_male' ? parsedPreferences.assistantVoiceAssignments?.en_male : parsedPreferences.assistantVoiceAssignments?.en_female) || parsedPreferences.assistantVoiceAssignments?.en_male || '',
        },
        enabledPageIds: enabledPageIds.includes('dashboard')
          ? enabledPageIds
          : ['dashboard', ...enabledPageIds],
      },
    }
  } catch {
    return DEFAULT_DASHBOARD_STATE
  }
}

export function saveDashboardState(state: DashboardState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}
