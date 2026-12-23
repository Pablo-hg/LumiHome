import { calendarEventTiming } from './calendarTiming.js'

const STORAGE_TOKEN = 'pablo-tablet.mobile-token.v1'
const SOCKET_RECONNECT_DELAY_MS = 1800
const SOCKET_OFFLINE_GRACE_MS = 6000
const SOCKET_HEARTBEAT_INTERVAL_MS = 8000
const SOCKET_HEARTBEAT_TIMEOUT_MS = 5000
const PAIRING_POLL_LIMIT_MS = 6 * 60_000
const connectionLabel = document.querySelector('#connection-label')
const refreshButton = document.querySelector('#refresh-button')
const pairScreen = document.querySelector('#pair-screen')
const lockedScreen = document.querySelector('#locked-screen')
const lockedMessage = document.querySelector('#locked-message')
const appScreen = document.querySelector('#app-screen')
const offlineBanner = document.querySelector('#offline-banner')
const editorContent = document.querySelector('#editor-content')
const toastElement = document.querySelector('#toast')
const tabs = [...document.querySelectorAll('[data-tab]')]

let credential = localStorage.getItem(STORAGE_TOKEN)
let deferredInstallPrompt = null
let installed = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true
let dashboard = null
let dashboardRevision = null
let tabletTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid'
let calendarEditing = null
let calendarFormDirty = false
let noteEditing = null
let savingState = false
let activeTab = 'overview'
let socket = null
let reconnectTimer = null
let offlineTimer = null
let heartbeatTimer = null
let heartbeatTimeout = null
let reloadTimer = null
let online = false
let photoUrls = []
let feedbackReports = []
let sendingFeedback = false
let uploadingPhotos = false
let uploadedPhotos = new WeakSet()
let renderedLanguage = null
const feedbackCheckedAt = new Map()
const FEEDBACK_FINAL_STATUSES = new Set(['implemented', 'closed'])

const mobileEnglish = {
  'Fecha de inicio': 'Start date', 'Fecha de fin': 'End date', 'Hora de inicio': 'Start time', 'Hora de fin': 'End time',
  'Guardar evento': 'Save event', 'Cancelar': 'Cancel', 'Nuevo evento': 'New event', 'Editar evento': 'Edit event',
  'Repetición': 'Repeat', 'No se repite': 'Does not repeat', 'Cada día': 'Daily', 'Cada semana': 'Weekly', 'Cada mes': 'Monthly', 'Cada año': 'Yearly',
  'Lugar': 'Location', 'Recordatorios': 'Reminders', 'Añadir aviso': 'Add reminder', 'Fecha del aviso': 'Reminder date', 'Hora del aviso': 'Reminder time', 'Quitar aviso': 'Remove reminder',
  'Hora de la tablet ({{zone}})': 'Tablet time ({{zone}})', 'Zona horaria: {{zone}}': 'Time zone: {{zone}}',
  'Escribe un título y revisa que el fin sea posterior al inicio.': 'Enter a title and make sure the end is after the start.',
  'El evento ha cambiado en la tablet. Cancela y vuelve a abrirlo.': 'The event changed on the tablet. Cancel and open it again.',
  'Solo lectura · edita en el calendario de origen': 'Read-only · edit in the original calendar',
  'Guarda o cancela el editor primero.': 'Save or cancel the editor first.',
  '¿Descartar los cambios del evento?': 'Discard the event changes?',
  '¿Descartar los cambios de la nota?': 'Discard the note changes?',
  'Editar nota': 'Edit note', 'Guardar nota': 'Save note', 'Nota guardada': 'Note saved',
  'La nota ha cambiado en la tablet. Pulsa «Guardar nota» otra vez para usar tu texto.': 'The note changed on the tablet. Tap “Save note” again to use your text.',
  'La nota ya no está en la tablet. Copia tu texto si quieres conservarlo.': 'The note is no longer on the tablet. Copy your text if you want to keep it.',
  'Sin conexión con la tablet. Reintentando…': 'No connection to the tablet. Retrying…',
  'Eventos y tareas': 'Events and tasks', 'Calendario local': 'Local calendar', 'Sincronización pendiente o con error': 'Sync pending or failed',
  'Los datos han cambiado. Revisa la versión actual y vuelve a guardar.': 'Data has changed. Review the current version and save again.',

  'Ej. Móvil de Pablo': 'E.g. Pablo’s phone',
  'Acceso directo en tu móvil': 'Shortcut on your phone',
  'Abre Pablo Tablet desde la pantalla de inicio, sin escanear el QR cada vez.': 'Open Pablo Tablet from your home screen without scanning the QR code each time.',
  'Añadir a pantalla de inicio': 'Add to home screen',
  'Instalar Pablo Tablet': 'Install Pablo Tablet',
  'Necesitas seguir en la misma Wi-Fi que la tablet. Si cambia su dirección IP, utiliza la nueva dirección que aparece en Ajustes.': 'Stay on the same Wi-Fi as the tablet. If its IP address changes, use the new address shown in Settings.',
  'Abre el menú ⋮ del navegador y pulsa «Añadir a pantalla de inicio» o «Instalar aplicación». Después confirma para crear el acceso directo.': 'Open the browser’s ⋮ menu and tap “Add to home screen” or “Install app”. Then confirm to create the shortcut.',
  'En Safari, pulsa Compartir y elige «Añadir a pantalla de inicio». Si no aparece, abre esta dirección en Safari.': 'In Safari, tap Share and choose “Add to Home Screen”. If unavailable, open this address in Safari.',
  'Abre el menú del navegador y busca «Instalar» o «Crear acceso directo».': 'Open your browser menu and look for “Install” or “Create shortcut”.',
  'Conectando…': 'Connecting…',
  'Actualizar': 'Refresh',
  'Nuevo dispositivo': 'New device',
  'Vincular este móvil': 'Link this phone',
  'Elige un nombre reconocible y solicita permiso. Después tendrás que aceptarlo en la pantalla de la tablet.': 'Choose a recognisable name and request access. You will then need to accept it on the tablet screen.',
  'Nombre del dispositivo': 'Device name',
  'Solicitar autorización': 'Request access',
  'Acceso protegido': 'Protected access',
  'Dispositivos no autorizados': 'Unauthorised devices',
  'Abre Ajustes → Administración móvil en la tablet y escanea el QR temporal.': 'Open Settings → Mobile administration on the tablet and scan the temporary QR code.',
  'Sin conexión con la tablet. La edición está bloqueada hasta reconectar.': 'No connection to the tablet. Editing is locked until it reconnects.',
  'Secciones del editor': 'Editor sections',
  'Inicio': 'Home', 'Notas': 'Notes', 'Calendario': 'Calendar', 'Reloj': 'Clock', 'Tiempo': 'Weather', 'Fotos': 'Photos', 'Panel': 'Dashboard', 'Ajustes': 'Settings', 'Comentarios': 'Feedback', 'Galería': 'Gallery',
  'Tu panel': 'Your dashboard',
  'Resumen en tiempo real de la tablet': 'Real-time tablet overview',
  'Notas activas': 'Active notes', 'Tareas pendientes': 'Pending tasks', 'Alarmas activas': 'Active alarms', 'Fotos guardadas': 'Saved photos',
  'Funcionamiento local': 'Local operation',
  'Este editor habla directamente con la tablet por la Wi‑Fi. No utiliza una nube ni una base de datos externa. Si se pierde la conexión, conserva la vista actual pero bloquea la edición hasta reconectar.': 'This editor communicates directly with the tablet over Wi-Fi. It does not use cloud storage or an external database. If the connection is lost, it keeps the current view but locks editing until it reconnects.',
  'Crear, fijar, editar y archivar': 'Create, pin, edit and archive',
  'Título': 'Title', 'Contenido': 'Content', 'Añadir nota': 'Add note', 'Sin título': 'Untitled', 'Dibujo local': 'Local drawing',
  'Este dibujo puede verse y conservarse, pero su edición se realiza en la tablet.': 'This drawing can be viewed and kept here, but it must be edited on the tablet.',
  'Editar': 'Edit', 'Desfijar': 'Unpin', 'Fijar': 'Pin', 'Archivar': 'Archive', 'Eliminar': 'Delete', 'No hay notas activas.': 'There are no active notes.',
  'Eventos y tareas locales': 'Local events and tasks', 'Se guarda solo en la tablet.': 'Saved on the tablet only.', 'Guardar también en': 'Also save to', 'Sin marcar, se guarda solo en la tablet. Lo envía la tablet y después se cambia o se borra allí.': 'If unticked, it stays on the tablet only. The tablet sends it; after that, change or delete it there.', 'Pendiente de enviar a {{name}}': 'Waiting to be sent to {{name}}', 'No se ha podido enviar a {{name}}': 'Could not send it to {{name}}', 'Tipo': 'Type', 'Evento': 'Event', 'Tarea': 'Task', 'Cumpleaños': 'Birthday', 'Fecha': 'Date', 'Hora': 'Time', 'Añadir al calendario': 'Add to calendar', 'Todo el día': 'All day',
  'Reabrir': 'Reopen', 'Completar': 'Complete', 'Cambiar título': 'Change title', 'No hay eventos todavía.': 'There are no events yet.',
  'Alarmas y temporizadores': 'Alarms and timers', 'Nombre': 'Name', 'Alarma': 'Alarm', 'Crear alarma diaria': 'Create daily alarm', 'Activa': 'Enabled', 'Desactivada': 'Disabled', 'Desactivar': 'Disable', 'Activar': 'Enable', 'No hay alarmas.': 'There are no alarms.',
  'Temporizador': 'Timer', 'Minutos': 'Minutes', 'Añadir temporizador': 'Add timer', 'se inicia desde la tablet': 'started from the tablet', 'No hay temporizadores.': 'There are no timers.',
  'Ciudades guardadas en la tablet': 'Cities saved on the tablet', 'Ciudad': 'City', 'Ej. Madrid': 'E.g. London', 'Buscar y añadir ciudad': 'Search and add city', 'Usar como principal': 'Use as primary', 'No hay ciudades configuradas.': 'No cities are configured.',
  'Visibilidad de páginas y widgets': 'Page and widget visibility', 'Páginas': 'Pages', 'Widgets de inicio': 'Home widgets',
  'El tamaño y la posición exacta de la cuadrícula 3 × 4 se ajustan mejor arrastrando los widgets directamente en la tablet.': 'The exact size and position in the 3 × 4 grid are best adjusted by dragging widgets directly on the tablet.',
  'Configura desde el móvil el modo nocturno de la tablet': 'Configure tablet night mode from your phone', 'Modo nocturno automático': 'Automatic night mode',
  'La tablet aplicará el tema oscuro, el brillo y los volúmenes indicados durante este horario.': 'The tablet will apply the dark theme, brightness and volume levels during this schedule.',
  'Horario': 'Schedule', 'Desde': 'From', 'Hasta': 'Until', 'Brillo nocturno': 'Night brightness', 'Alarmas por la noche': 'Alarms at night', 'Volumen nocturno': 'Night volume', 'Guardar en la tablet': 'Save to tablet',
  'Los ajustes diurnos se conservan y se recuperan automáticamente al terminar el horario.': 'Daytime settings are preserved and restored automatically when the schedule ends.',
  'Comentarios y mejoras': 'Feedback and improvements', 'Comunica errores, sugerencias o nuevas funciones': 'Report errors, suggestions or new features', 'Cómo funciona': 'How it works',
  'El comentario se guarda en la tablet y se publica como incidencia en GitHub, donde cualquiera puede leerlo. Aquí verás si está enviado, visto, en desarrollo o implementado.': 'Feedback is saved on the tablet and published as a GitHub issue that anyone can read. Here you can see whether it has been sent, seen, is in progress or has been implemented.', 'Asistente': 'Assistant', 'Ver en GitHub': 'View on GitHub', 'Enviando…': 'Sending…', 'Enviar comentario': 'Send feedback',
  'Error': 'Error', 'Mejora': 'Improvement', 'Nueva función': 'New feature', 'Importancia': 'Priority', 'Normal': 'Normal', 'Baja': 'Low', 'Alta': 'High', 'Bloqueante': 'Blocking', 'Resumen breve': 'Short summary', 'Apartado afectado': 'Affected section', 'Administración móvil': 'Mobile administration', 'Actualizaciones': 'Updates', 'Otro': 'Other', 'Descripción': 'Description',
  'Explica qué ocurre o qué te gustaría mejorar': 'Explain what happens or what you would like to improve',
  'He revisado el texto: será público y no contiene datos personales.': 'I have reviewed the text: it will be public and contains no personal data.',
  'Guardado en la tablet; todavía no se ha enviado.': 'Saved on the tablet; not sent yet.', 'Reintentar envío': 'Retry submission', 'Enviar ahora': 'Send now', 'Actualizar estado': 'Refresh status', 'Todavía no has enviado ningún comentario desde este dispositivo.': 'You have not sent any feedback from this device yet.',
  'Sube y visualiza imágenes guardadas en la tablet': 'Upload and view images saved on the tablet', 'Elegir fotografías': 'Choose photos', 'Subir a la tablet': 'Upload to tablet',
  'El límite depende del almacenamiento libre de la tablet. El borrado se realiza desde la propia tablet.': 'The limit depends on free tablet storage. Photos are deleted from the tablet itself.', 'No hay fotos guardadas.': 'There are no saved photos.',
  'Sincronización activa': 'Sync active', 'Sin conexión': 'Offline', 'No autorizado': 'Unauthorised', 'Pendiente de autorización': 'Awaiting authorisation',
  'móvil autorizado': 'authorised phone', 'Conectado · {{name}}': 'Connected · {{name}}',
  'Este móvil ya no está autorizado. Vuelve a vincularlo desde la tablet.': 'This phone is no longer authorised. Link it again from the tablet.',
  'El acceso de este móvil se ha revocado desde la tablet. Escanea un QR nuevo para volver a vincularlo.': 'Access for this phone was revoked from the tablet. Scan a new QR code to link it again.',
  'Escribe un nombre para reconocer este móvil.': 'Enter a name to identify this phone.', 'Solicitud enviada. Acéptala físicamente en la tablet.': 'Request sent. Accept it physically on the tablet.', 'Móvil vinculado correctamente': 'Phone linked successfully',
  'No se pudo completar la operación.': 'The operation could not be completed.', 'No se pudo buscar la ciudad.': 'The city could not be searched.', 'No se encontró esa ciudad.': 'That city could not be found.', 'Esa ciudad ya está añadida.': 'That city has already been added.', 'El horario nocturno no es válido.': 'The night-mode schedule is invalid.',
  '¿Eliminar esta nota?': 'Delete this note?', '¿Eliminar este elemento del calendario?': 'Delete this calendar item?', '¿Eliminar esta alarma?': 'Delete this alarm?',
  'Dibujo': 'Drawing', 'Guardado, pero el envío ha fallado': 'Saved, but submission failed',
  'Finalizado': 'Finished', 'Vencida': 'Overdue', 'Se repite': 'Repeats', 'Próximo': 'Upcoming', 'En curso': 'In progress',
  'Datos actualizados': 'Data refreshed', 'Nota creada': 'Note created', 'Calendario actualizado': 'Calendar updated', 'Alarma creada': 'Alarm created', 'Temporizador añadido': 'Timer added', 'Ubicación añadida': 'Location added',
  'Buscando {{name}}…': 'Searching for {{name}}…', 'Subiendo {{name}}…': 'Uploading {{name}}…', 'Foto guardada en la tablet': 'Photo saved on the tablet', '{{count}} fotos guardadas en la tablet': '{{count}} photos saved on the tablet', 'Modo nocturno actualizado en la tablet': 'Night mode updated on the tablet',
  'Los eventos finalizados son de solo lectura.': 'Finished events are read-only.',
  'Enviando solicitud a la tablet…': 'Sending request to the tablet…', 'La solicitud se ha rechazado.': 'The request was rejected.', 'La solicitud ha caducado. Genera otro QR.': 'The request has expired. Generate another QR code.',
}

function language() { return dashboard?.preferences?.language === 'en' ? 'en' : 'es' }
function locale() { return language() === 'en' ? 'en-GB' : 'es-ES' }
function tr(key, values = {}) {
  const template = language() === 'en' ? (mobileEnglish[key] ?? key) : key
  return Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{{${name}}}`, String(value)), template)
}

function translateCalendarTiming(value) {
  const duration = /^(\d+) (día|días)$/.exec(value)
  if (duration && language() === 'en') return `${duration[1]} ${duration[1] === '1' ? 'day' : 'days'}`
  return tr(value)
}

function translateShell() {
  document.documentElement.lang = language()
  document.querySelectorAll('[data-i18n]').forEach((element) => { element.textContent = tr(element.dataset.i18n) })
  document.querySelectorAll('[data-i18n-aria]').forEach((element) => { element.setAttribute('aria-label', tr(element.dataset.i18nAria)) })
  document.querySelectorAll('[data-i18n-placeholder]').forEach((element) => { element.setAttribute('placeholder', tr(element.dataset.i18nPlaceholder)) })
  updateInstallButton()
}

function updateInstallButton() {
  document.querySelector('#install-button').textContent = tr(deferredInstallPrompt ? 'Instalar Pablo Tablet' : 'Añadir a pantalla de inicio')
}

function showInstallHelp() {
  const help = document.querySelector('#install-help')
  const appleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  help.textContent = tr(appleMobile ? 'En Safari, pulsa Compartir y elige «Añadir a pantalla de inicio». Si no aparece, abre esta dirección en Safari.' : /Android/i.test(navigator.userAgent) ? 'Abre el menú ⋮ del navegador y pulsa «Añadir a pantalla de inicio» o «Instalar aplicación». Después confirma para crear el acceso directo.' : 'Abre el menú del navegador y busca «Instalar» o «Crear acceso directo».')
  help.classList.remove('hidden')
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  deferredInstallPrompt = event
  updateInstallButton()
})
window.addEventListener('appinstalled', () => {
  installed = true
  deferredInstallPrompt = null
  document.querySelector('#install-card').classList.add('hidden')
})
document.querySelector('#install-button').addEventListener('click', async () => {
  const prompt = deferredInstallPrompt
  if (!prompt) { showInstallHelp(); return }
  deferredInstallPrompt = null
  updateInstallButton()
  try {
    await prompt.prompt()
    const choice = await prompt.userChoice
    if (choice.outcome === 'accepted') {
      installed = true
      document.querySelector('#install-card').classList.add('hidden')
    }
  } catch { showInstallHelp() }
})

const params = new URLSearchParams(location.search)
const pairingToken = params.get('pair')

function localId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character])
}

function toast(message) {
  toastElement.textContent = message
  toastElement.classList.remove('hidden')
  window.clearTimeout(toast.timer)
  toast.timer = window.setTimeout(() => toastElement.classList.add('hidden'), 2600)
}

function showOnly(screen) {
  pairScreen.classList.toggle('hidden', screen !== 'pair')
  lockedScreen.classList.toggle('hidden', screen !== 'locked')
  appScreen.classList.toggle('hidden', screen !== 'app')
  document.querySelector('#install-card').classList.toggle('hidden', screen !== 'app' || installed)
}

function setConnection(isOnline, label) {
  online = isOnline
  connectionLabel.textContent = label
  offlineBanner.classList.toggle('hidden', isOnline)
  editorContent.querySelectorAll('button,input,textarea,select').forEach((control) => { control.disabled = !isOnline })
}

function revokeLocalAuthorization(message = tr('Este móvil ya no está autorizado. Vuelve a vincularlo desde la tablet.')) {
  localStorage.removeItem(STORAGE_TOKEN)
  credential = null
  dashboard = null
  dashboardRevision = null
  calendarEditing = null
  calendarFormDirty = false
  noteEditing = null
  editorContent.replaceChildren()
  photoUrls.forEach((url) => URL.revokeObjectURL(url))
  photoUrls = []
  disconnectSocket()
  lockedMessage.textContent = message
  showOnly('locked')
  setConnection(false, tr('No autorizado'))
}

async function api(path, options = {}) {
  const headers = new Headers(options.headers ?? {})
  if (credential) headers.set('Authorization', `Bearer ${credential}`)
  if (options.body && typeof options.body === 'string') headers.set('Content-Type', 'application/json; charset=utf-8')
  const response = await fetch(path, { ...options, headers })
  if (response.status === 401) {
    revokeLocalAuthorization()
    throw new Error(tr('Este móvil ya no está autorizado. Vuelve a vincularlo desde la tablet.'))
  }
  const type = response.headers.get('content-type') ?? ''
  const data = type.includes('application/json') ? await response.json() : null
  if (!response.ok) {
    const error = new Error(response.status === 409 ? tr('Los datos han cambiado. Revisa la versión actual y vuelve a guardar.') : data?.error ?? `Error ${response.status}`)
    error.status = response.status
    throw error
  }
  return data
}

function normalizeState(value) {
  const state = value && typeof value === 'object' ? value : {}
  state.notes = Array.isArray(state.notes) ? state.notes : []
  state.calendarEvents = Array.isArray(state.calendarEvents) ? state.calendarEvents : []
  state.alarms = Array.isArray(state.alarms) ? state.alarms : []
  state.timers = Array.isArray(state.timers) ? state.timers : []
  state.galleryPhotos = Array.isArray(state.galleryPhotos) ? state.galleryPhotos : []
  state.weatherLocations = Array.isArray(state.weatherLocations) ? state.weatherLocations : []
  state.widgets = Array.isArray(state.widgets) ? state.widgets : []
  state.preferences = state.preferences && typeof state.preferences === 'object' ? state.preferences : {}
  state.preferences.enabledPageIds = Array.isArray(state.preferences.enabledPageIds) ? state.preferences.enabledPageIds : ['dashboard']
  state.preferences.nightModeEnabled = typeof state.preferences.nightModeEnabled === 'boolean' ? state.preferences.nightModeEnabled : true
  state.preferences.nightModeStart = validTime(state.preferences.nightModeStart) ? state.preferences.nightModeStart : '22:30'
  state.preferences.nightModeEnd = validTime(state.preferences.nightModeEnd) ? state.preferences.nightModeEnd : '07:00'
  state.preferences.nightBrightness = clampNumber(state.preferences.nightBrightness, 1, 30, 5)
  state.preferences.nightAlarmVolume = clampNumber(state.preferences.nightAlarmVolume, 0, 100, 30)
  state.preferences.nightMediaVolume = clampNumber(state.preferences.nightMediaVolume, 0, 100, 12)
  return state
}

function validTime(value) {
  const match = /^(\d{2}):(\d{2})$/.exec(String(value ?? ''))
  return Boolean(match && Number(match[1]) <= 23 && Number(match[2]) <= 59)
}

function clampNumber(value, minimum, maximum, fallback) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.min(maximum, Math.max(minimum, Math.round(number))) : fallback
}

async function loadState(silent = false) {
  try {
    const result = await api('/api/state')
    if (savingState || !credential || (dashboardRevision !== null && result.updatedAt != null && result.updatedAt < dashboardRevision)) return
    dashboard = normalizeState(result.state)
    dashboardRevision = result.updatedAt ?? null
    if (result.timeZone) {
      try { new Intl.DateTimeFormat('en', { timeZone: result.timeZone }); tabletTimeZone = result.timeZone } catch { }
    }
    setConnection(true, tr('Conectado · {{name}}', { name: result.device?.name ?? tr('móvil autorizado') }))
    if (!(activeTab === 'calendar' && calendarFormDirty)) render()
    if (!silent) toast(tr('Datos actualizados'))
  } catch (error) {
    if (credential) setConnection(false, tr('Sin conexión'))
    if (!silent) toast(error.message)
    throw error
  }
}

async function saveState(message = language() === 'en' ? 'Change saved' : 'Cambio guardado', nextState = dashboard, submittedForm = null) {
  if (!online || !dashboard || savingState) return false
  savingState = true
  try {
    const result = await api('/api/state', { method: 'PUT', body: JSON.stringify({ state: nextState, expectedUpdatedAt: dashboardRevision }) })
    dashboard = nextState
    dashboardRevision = result.updatedAt ?? dashboardRevision
    submittedForm?.reset()
    toast(message)
    return true
  } catch (error) {
    savingState = false
    if (credential) await loadState(true).catch(() => {})
    throw error
  } finally {
    savingState = false
    if (!(activeTab === 'calendar' && calendarFormDirty)) render()
  }
}

async function loadFeedback(silent = false) {
  try {
    const result = await api('/api/feedback')
    feedbackReports = Array.isArray(result.reports) ? result.reports : []
    if (activeTab === 'feedback') render()
    void refreshOpenFeedback()
  } catch (error) {
    if (!silent) toast(error.message)
    throw error
  }
}

// La tablet guarda el último estado conocido; aquí se consulta el actual. El servicio
// admite 10 peticiones por minuto, así que se limitan y no se repiten enseguida.
async function refreshOpenFeedback() {
  const due = feedbackReports
    .filter((report) => report.githubIssueNumber && !FEEDBACK_FINAL_STATUSES.has(report.status) && Date.now() - (feedbackCheckedAt.get(report.id) ?? 0) > 60_000)
    .slice(0, 5)
  for (const { id } of due) {
    if (activeTab !== 'feedback' || !online) return
    feedbackCheckedAt.set(id, Date.now())
    try {
      replaceFeedback((await api(`/api/feedback/${encodeURIComponent(id)}/refresh`, { method: 'POST' })).report)
    } catch { return } // Se conserva el último estado; el botón permite reintentar y ver el motivo.
  }
}

function replaceFeedback(report) {
  feedbackReports = feedbackReports.map((item) => item.id === report.id ? report : item)
  if (activeTab === 'feedback') render()
}

function disconnectSocket() {
  window.clearTimeout(reconnectTimer)
  window.clearTimeout(reloadTimer)
  window.clearTimeout(offlineTimer)
  stopHeartbeat()
  const activeSocket = socket
  socket = null
  if (activeSocket) activeSocket.close()
}

function stopHeartbeat() {
  window.clearTimeout(heartbeatTimer)
  window.clearTimeout(heartbeatTimeout)
  heartbeatTimer = null
  heartbeatTimeout = null
}

function scheduleHeartbeat(activeSocket) {
  stopHeartbeat()
  // El servidor corta a los 10 s sin noticias del móvil: recibir cambios no debe aplazar el siguiente aviso.
  heartbeatTimer = window.setTimeout(() => {
    if (socket !== activeSocket || activeSocket.readyState !== WebSocket.OPEN) return
    scheduleHeartbeat(activeSocket)
    activeSocket.send('ping')
    heartbeatTimeout = window.setTimeout(() => {
      if (socket === activeSocket && activeSocket.readyState === WebSocket.OPEN) activeSocket.close()
    }, SOCKET_HEARTBEAT_TIMEOUT_MS)
  }, SOCKET_HEARTBEAT_INTERVAL_MS)
}

function connectSocket() {
  if (!credential) return
  window.clearTimeout(reconnectTimer)
  stopHeartbeat()
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  const activeSocket = new WebSocket(`${protocol}//${location.host}/ws?token=${encodeURIComponent(credential)}`)
  socket = activeSocket
  activeSocket.addEventListener('open', () => {
    window.clearTimeout(offlineTimer)
    offlineTimer = null
    setConnection(true, tr('Sincronización activa'))
    void loadState(true).catch(() => {})
    scheduleHeartbeat(activeSocket)
  })
  activeSocket.addEventListener('message', (event) => {
    if (socket !== activeSocket) return
    try {
      const message = JSON.parse(event.data)
      window.clearTimeout(heartbeatTimeout)
      heartbeatTimeout = null
      if (message.type === 'state-changed') {
        window.clearTimeout(reloadTimer)
        reloadTimer = window.setTimeout(() => void loadState(true).catch(() => {}), 180)
      } else if (message.type === 'authorization-revoked') {
        revokeLocalAuthorization(tr('El acceso de este móvil se ha revocado desde la tablet. Escanea un QR nuevo para volver a vincularlo.'))
      }
    } catch { }
  })
  activeSocket.addEventListener('close', () => {
    if (socket !== activeSocket) return
    stopHeartbeat()
    if (offlineTimer === null) {
      offlineTimer = window.setTimeout(() => {
        if (!socket || socket.readyState !== WebSocket.OPEN) setConnection(false, tr('Sin conexión'))
      }, SOCKET_OFFLINE_GRACE_MS)
    }
    reconnectTimer = window.setTimeout(connectSocket, SOCKET_RECONNECT_DELAY_MS)
  })
  activeSocket.addEventListener('error', () => activeSocket.close())
}

function title(title, subtitle, action = '') {
  return `<div class="section-title"><div><h1>${escapeHtml(tr(title))}</h1><p>${escapeHtml(tr(subtitle))}</p></div>${action}</div>`
}

function renderOverview() {
  const photos = dashboard.galleryPhotos.filter((photo) => !photo.deletedAt)
  const tasks = dashboard.calendarEvents.filter((event) => event.type === 'task' && !event.completed)
  return `${title('Tu panel', 'Resumen en tiempo real de la tablet')}
    <div class="summary-grid">
      <div class="summary-card"><strong>${dashboard.notes.filter((note) => !note.archived).length}</strong><span>${tr('Notas activas')}</span></div>
      <div class="summary-card"><strong>${tasks.length}</strong><span>${tr('Tareas pendientes')}</span></div>
      <div class="summary-card"><strong>${dashboard.alarms.filter((alarm) => alarm.enabled).length}</strong><span>${tr('Alarmas activas')}</span></div>
      <div class="summary-card"><strong>${photos.length}</strong><span>${tr('Fotos guardadas')}</span></div>
    </div>
    <div class="card"><h2>${tr('Funcionamiento local')}</h2><p>${tr('Este editor habla directamente con la tablet por la Wi‑Fi. No utiliza una nube ni una base de datos externa. Si se pierde la conexión, conserva la vista actual pero bloquea la edición hasta reconectar.')}</p></div>`
}

function renderNoteEditor() {
  return `<form id="note-edit-form" class="card form-grid">
      <h2 class="full">${tr('Editar nota')}</h2>
      <label class="full">${tr('Título')}<input name="title" maxlength="80" value="${escapeHtml(noteEditing.title)}" /></label>
      <label class="full">${tr('Contenido')}<textarea name="content" maxlength="2000" rows="8">\n${escapeHtml(noteEditing.content)}</textarea></label>
      <div class="full actions"><button class="primary-button" type="submit">${tr('Guardar nota')}</button><button type="button" data-action="cancel-note-edit">${tr('Cancelar')}</button></div>
    </form>`
}

function renderNotes() {
  const notes = dashboard.notes.filter((note) => !note.archived).sort((a, b) => Number(b.pinned) - Number(a.pinned))
  return `${title('Notas', 'Crear, fijar, editar y archivar')}
    <form id="note-form" class="card form-grid">
      <label>${tr('Título')}<input name="title" maxlength="80" required /></label>
      <label class="full">${tr('Contenido')}<textarea name="content" maxlength="2000" required></textarea></label>
      <button class="primary-button full" type="submit">${tr('Añadir nota')}</button>
    </form>
    ${noteEditing ? renderNoteEditor() : ''}
    <div class="item-list">${notes.length ? notes.map((note) => `<article class="item"><div class="item-row"><div><strong>${note.pinned ? '📌 ' : ''}${escapeHtml(note.title || tr('Sin título'))}</strong><br><small>${note.type === 'drawing' ? tr('Dibujo local') : new Date(note.updatedAt ?? note.createdAt).toLocaleString(locale())}</small></div></div><p>${note.type === 'drawing' ? tr('Este dibujo puede verse y conservarse, pero su edición se realiza en la tablet.') : escapeHtml(note.content).replace(/\n/g, '<br>')}</p><div class="actions"><button data-action="edit-note" data-id="${note.id}">${tr('Editar')}</button><button data-action="pin-note" data-id="${note.id}">${tr(note.pinned ? 'Desfijar' : 'Fijar')}</button><button data-action="archive-note" data-id="${note.id}">${tr('Archivar')}</button><button class="danger" data-action="delete-note" data-id="${note.id}">${tr('Eliminar')}</button></div></article>`).join('') : `<div class="empty card">${tr('No hay notas activas.')}</div>`}</div>`
}

// La tablet reordena y completa los campos al guardar, así que no sirve comparar el evento entero.
function sameRevision(left, right) {
  return left.updatedAt === right.updatedAt
}

function isLocalEvent(event) {
  return !event.source || event.source === 'local'
}

const calendarProviderNames = { google: 'Google', outlook: 'Outlook' }

function connectedCalendarProviders() {
  const accounts = Array.isArray(dashboard.calendarAccounts) ? dashboard.calendarAccounts : []
  return Object.keys(calendarProviderNames).filter((provider) => accounts.some((account) => account.provider === provider && account.enabled !== false))
}

// La tablet guarda una copia por cuenta; en la lista basta con una fila si son iguales.
function joinCalendarCopies(events) {
  const instant = (date, time, timeZone) => {
    const utc = Date.parse(`${date}T${time}:00Z`)
    try {
      const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timeZone || tabletTimeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(utc))
      const value = (type) => parts.find((part) => part.type === type).value
      return utc * 2 - Date.parse(`${value('year')}-${value('month')}-${value('day')}T${value('hour')}:${value('minute')}:00Z`)
    } catch { return `${date}T${time} ${timeZone}` }
  }
  const key = (event) => JSON.stringify([event.title, event.allDay, event.allDay ? [event.date, event.endDate] : [instant(event.date, event.startTime, event.timeZone), instant(event.endDate || event.date, event.endTime, event.timeZone)]])
  const outlook = new Map()
  for (const event of events) if (event.source === 'outlook') outlook.set(key(event), [...(outlook.get(key(event)) ?? []), event])
  const hidden = new Set()
  const both = new Set()
  if (outlook.size) for (const event of events) {
    const twin = event.source === 'google' ? outlook.get(key(event))?.shift() : null
    if (twin) { hidden.add(twin.id); both.add(event.id) }
  }
  return events.filter((event) => !hidden.has(event.id)).map((event) => both.has(event.id) ? { ...event, inBothCalendars: true } : event)
}

function calendarToday() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tabletTimeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  const value = (type) => parts.find((part) => part.type === type).value
  return `${value('year')}-${value('month')}-${value('day')}`
}

// Los avisos se mueven lo mismo que el inicio del evento.
function shiftCalendarReminders(form, field) {
  const previous = field.dataset.previous ?? field.defaultValue
  if (!field.value || !field.validity.valid) return
  field.dataset.previous = field.value
  if (!previous || previous === field.value) return
  const instant = (date, time) => Date.parse(`${date}T${time}:00Z`)
  const offset = field.name === 'date' ? instant(field.value, '00:00') - instant(previous, '00:00') : instant('2000-01-01', field.value) - instant('2000-01-01', previous)
  form.querySelectorAll('[data-reminder-id]').forEach((row) => {
    const date = row.querySelector('[name="reminderDate"]')
    const time = row.querySelector('[name="reminderTime"]')
    const moved = new Date(instant(date.value, time.value) + offset)
    if (Number.isNaN(moved.getTime())) return
    date.value = moved.toISOString().slice(0, 10)
    time.value = moved.toISOString().slice(11, 16)
  })
}

function reminderFields(reminder) {
  return `<div class="calendar-reminder-fields" data-reminder-id="${escapeHtml(reminder.id)}"><label>${tr('Fecha del aviso')}<input name="reminderDate" type="date" value="${escapeHtml(reminder.date)}" required /></label><label>${tr('Hora del aviso')}<input name="reminderTime" type="time" value="${escapeHtml(reminder.time)}" required /></label><button type="button" class="danger" data-action="remove-calendar-reminder" aria-label="${tr('Quitar aviso')}">×</button></div>`
}

function renderCalendar() {
  const providers = connectedCalendarProviders()
  const events = joinCalendarCopies(dashboard.calendarEvents).sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`))
  const today = calendarToday()
  const item = calendarEditing ?? { type: 'event', title: '', date: today, endDate: today, startTime: '09:00', endTime: '10:00', recurrence: 'none', allDay: false, location: '', notes: '', reminders: [], timeZone: tabletTimeZone }
  const options = (values, selected) => values.map(([value, label]) => `<option value="${value}" ${selected === value ? 'selected' : ''}>${tr(label)}</option>`).join('')
  return `${title('Calendario', 'Eventos y tareas')}
    <form id="calendar-form" class="card form-grid calendar-form">
      <h2 class="full">${tr(calendarEditing ? 'Editar evento' : 'Nuevo evento')}</h2>
      <label class="full">${tr('Título')}<input name="title" maxlength="80" value="${escapeHtml(item.title)}" required /></label>
      <label>${tr('Tipo')}<select name="type">${options([['event','Evento'],['task','Tarea'],['birthday','Cumpleaños']], item.type)}</select></label>
      <label>${tr('Repetición')}<select name="recurrence">${options([['none','No se repite'],['daily','Cada día'],['weekly','Cada semana'],['monthly','Cada mes'],['yearly','Cada año']], item.recurrence ?? 'none')}</select></label>
      <label class="toggle full"><input name="allDay" type="checkbox" ${item.allDay ? 'checked' : ''} />${tr('Todo el día')}</label>
      <label>${tr('Fecha de inicio')}<input name="date" type="date" value="${escapeHtml(item.date)}" required /></label>
      <label>${tr('Fecha de fin')}<input name="endDate" type="date" value="${escapeHtml(item.endDate || item.date)}" required /></label>
      <label class="calendar-time-field" ${item.allDay ? 'hidden' : ''}>${tr('Hora de inicio')}<input name="startTime" type="time" value="${escapeHtml(item.startTime || '09:00')}" ${item.allDay ? '' : 'required'} /></label>
      <label class="calendar-time-field" ${item.allDay ? 'hidden' : ''}>${tr('Hora de fin')}<input name="endTime" type="time" value="${escapeHtml(item.endTime || '10:00')}" ${item.allDay ? '' : 'required'} /></label>
      <small class="full muted"><span class="calendar-local-only" ${providers.length && item.type === 'event' ? 'hidden' : ''}>${tr('Se guarda solo en la tablet.')} </span>${escapeHtml(tr(item.timeZone && item.timeZone !== tabletTimeZone ? 'Zona horaria: {{zone}}' : 'Hora de la tablet ({{zone}})', { zone: item.timeZone || tabletTimeZone }))}</small>
      <label class="full">${tr('Lugar')}<input name="location" maxlength="100" value="${escapeHtml(item.location || '')}" /></label>
      <label class="full">${tr('Notas')}<textarea name="notes" maxlength="500">${escapeHtml(item.notes || '')}</textarea></label>
      <fieldset class="full calendar-reminders"><legend>${tr('Recordatorios')}</legend><div id="calendar-reminder-list">${(item.reminders || []).map(reminderFields).join('')}</div><button type="button" class="secondary-button" data-action="add-calendar-reminder">+ ${tr('Añadir aviso')}</button></fieldset>
      ${providers.length ? `<fieldset class="full calendar-publish" ${item.type === 'event' ? '' : 'hidden'}><legend>${tr('Guardar también en')}</legend><div>${providers.map((provider) => `<label class="toggle"><input name="sendTo" type="checkbox" value="${provider}" ${(item.sendTo ?? []).includes(provider) ? 'checked' : ''} />${calendarProviderNames[provider]}</label>`).join('')}</div><small class="muted">${tr('Sin marcar, se guarda solo en la tablet. Lo envía la tablet y después se cambia o se borra allí.')}</small></fieldset>` : ''}
      <div class="full actions"><button class="primary-button" type="submit">${tr(calendarEditing ? 'Guardar evento' : 'Añadir al calendario')}</button><button type="button" data-action="cancel-calendar-edit">${tr('Cancelar')}</button></div>
    </form>
    <div class="item-list">${events.length ? events.map((event) => {
      const timing = calendarEventTiming({ ...event, timeZone: event.timeZone || tabletTimeZone })
      const endDate = event.endDate || event.date
      const dateRange = endDate === event.date ? event.date : `${event.date} → ${endDate}`
      const id = escapeHtml(event.id)
      const local = isLocalEvent(event)
      return `<article class="item calendar-item ${timing.ended ? 'is-ended' : ''}"><div class="item-row"><div><strong>${event.completed ? '✓ ' : ''}${escapeHtml(event.title)}</strong><br><small>${escapeHtml(dateRange)} · ${event.allDay ? tr('Todo el día') : `${escapeHtml(event.startTime)}–${escapeHtml(event.endTime)}`} · ${tr(event.type === 'task' ? 'Tarea' : event.type === 'birthday' ? 'Cumpleaños' : 'Evento')}${!event.allDay && event.timeZone && event.timeZone !== tabletTimeZone ? ` · ${escapeHtml(event.timeZone)}` : ''}</small><br><small>${local ? event.sendTo?.length ? tr(event.sendError ? 'No se ha podido enviar a {{name}}' : 'Pendiente de enviar a {{name}}', { name: event.sendTo.map((provider) => calendarProviderNames[provider] ?? '').join(', ') }) : tr('Calendario local') : `${event.inBothCalendars ? 'Google Calendar · Outlook' : event.source === 'google' ? 'Google Calendar' : 'Outlook'} · ${tr('Solo lectura · edita en el calendario de origen')}`}${!local && event.syncStatus !== 'synced' ? ` · ${tr('Sincronización pendiente o con error')}` : ''}</small><span class="calendar-event-status ${timing.ended ? 'is-ended' : timing.status === 'Vencida' ? 'is-overdue' : ''}">${escapeHtml(translateCalendarTiming(timing.durationLabel))} · ${escapeHtml(translateCalendarTiming(timing.status))}</span></div></div>${local ? `<div class="actions">${event.type === 'task' && (!event.recurrence || event.recurrence === 'none' || event.completed) ? `<button data-action="toggle-event" data-id="${id}">${tr(event.completed ? 'Reabrir' : 'Completar')}</button>` : ''}<button data-action="edit-event" data-id="${id}">${tr('Editar evento')}</button><button class="danger" data-action="delete-event" data-id="${id}">${tr('Eliminar')}</button></div>` : ''}</article>`
    }).join('') : `<div class="empty card">${tr('No hay eventos todavía.')}</div>`}</div>`
}

function renderClock() {
  return `${title('Reloj', 'Alarmas y temporizadores')}
    <form id="alarm-form" class="card form-grid"><label>${tr('Nombre')}<input name="label" maxlength="60" value="${tr('Alarma')}" required /></label><label>${tr('Hora')}<input name="time" type="time" required /></label><button class="primary-button full" type="submit">${tr('Crear alarma diaria')}</button></form>
    <div class="item-list">${dashboard.alarms.map((alarm) => `<article class="item"><div class="item-row"><div><strong>${escapeHtml(alarm.time)} · ${escapeHtml(alarm.label)}</strong><br><small>${tr(alarm.enabled ? 'Activa' : 'Desactivada')}</small></div></div><div class="actions"><button data-action="toggle-alarm" data-id="${alarm.id}">${tr(alarm.enabled ? 'Desactivar' : 'Activar')}</button><button class="danger" data-action="delete-alarm" data-id="${alarm.id}">${tr('Eliminar')}</button></div></article>`).join('') || `<div class="empty card">${tr('No hay alarmas.')}</div>`}</div>
    <form id="timer-form" class="card form-grid"><label>${tr('Nombre')}<input name="label" maxlength="60" value="${tr('Temporizador')}" required /></label><label>${tr('Minutos')}<input name="minutes" type="number" min="1" max="1440" value="5" required /></label><button class="primary-button full" type="submit">${tr('Añadir temporizador')}</button></form>
    <div class="item-list">${dashboard.timers.map((timer) => `<article class="item"><div class="item-row"><div><strong>${escapeHtml(timer.label)}</strong><br><small>${Math.ceil(timer.durationSeconds / 60)} min · ${tr('se inicia desde la tablet')}</small></div></div><div class="actions"><button class="danger" data-action="delete-timer" data-id="${timer.id}">${tr('Eliminar')}</button></div></article>`).join('') || `<div class="empty card">${tr('No hay temporizadores.')}</div>`}</div>`
}

function renderWeather() {
  const locations = dashboard.weatherLocations
  return `${title('Tiempo', 'Ciudades guardadas en la tablet')}
    <form id="weather-form" class="card form-grid"><label class="full">${tr('Ciudad')}<input name="name" maxlength="100" minlength="2" placeholder="${tr('Ej. Madrid')}" autocomplete="off" required /></label><button class="primary-button full" type="submit">${tr('Buscar y añadir ciudad')}</button></form>
    <div class="item-list">${locations.map((location) => `<article class="item"><div class="item-row"><div><strong>${location.id === dashboard.homeWeatherLocationId ? '⌂ ' : ''}${escapeHtml(location.name)}</strong><br><small>${escapeHtml([location.region, location.country].filter(Boolean).join(', '))} · ${location.latitude.toFixed(3)}, ${location.longitude.toFixed(3)}</small></div></div><div class="actions"><button data-action="home-weather" data-id="${location.id}">${tr('Usar como principal')}</button><button class="danger" data-action="delete-weather" data-id="${location.id}">${tr('Eliminar')}</button></div></article>`).join('') || `<div class="empty card">${tr('No hay ciudades configuradas.')}</div>`}</div>`
}

function renderLayout() {
  const pages = [{ id: 'calendar', name: 'Calendario' }, { id: 'clock', name: 'Reloj' }, { id: 'weather', name: 'Tiempo' }, { id: 'notes', name: 'Notas' }, { id: 'gallery', name: 'Galería' }]
  return `${title('Panel', 'Visibilidad de páginas y widgets')}
    <div class="card item-list"><h2>${tr('Páginas')}</h2>${pages.map((page) => `<label class="toggle"><input type="checkbox" data-action="toggle-page" data-id="${page.id}" ${dashboard.preferences.enabledPageIds.includes(page.id) ? 'checked' : ''} />${tr(page.name)}</label>`).join('')}</div>
    <div class="card item-list"><h2>${tr('Widgets de inicio')}</h2>${dashboard.widgets.map((widget) => `<label class="toggle"><input type="checkbox" data-action="toggle-widget" data-id="${widget.id}" ${widget.visible !== false ? 'checked' : ''} />${escapeHtml(tr(widget.title ?? widget.id))}</label>`).join('')}</div>
    <div class="card"><p>${tr('El tamaño y la posición exacta de la cuadrícula 3 × 4 se ajustan mejor arrastrando los widgets directamente en la tablet.')}</p></div>`
}

function renderSettings() {
  const preferences = dashboard.preferences
  return `${title('Ajustes', 'Configura desde el móvil el modo nocturno de la tablet')}
    <form id="night-settings-form" class="card night-settings-form">
      <label class="mobile-switch"><span><strong>${tr('Modo nocturno automático')}</strong><small>${tr('La tablet aplicará el tema oscuro, el brillo y los volúmenes indicados durante este horario.')}</small></span><input name="nightModeEnabled" type="checkbox" ${preferences.nightModeEnabled ? 'checked' : ''} /></label>
      <fieldset ${preferences.nightModeEnabled ? '' : 'disabled'}>
        <legend>${tr('Horario')}</legend>
        <div class="night-time-grid">
          <label>${tr('Desde')}<input name="nightModeStart" type="time" value="${escapeHtml(preferences.nightModeStart)}" required /></label>
          <label>${tr('Hasta')}<input name="nightModeEnd" type="time" value="${escapeHtml(preferences.nightModeEnd)}" required /></label>
        </div>
        <label class="range-setting"><span><strong>${tr('Brillo nocturno')}</strong><output id="night-brightness-output">${preferences.nightBrightness}%</output></span><input name="nightBrightness" type="range" min="1" max="30" step="1" value="${preferences.nightBrightness}" data-output="night-brightness-output" /></label>
        <label class="range-setting"><span><strong>${tr('Alarmas por la noche')}</strong><output id="night-alarm-output">${preferences.nightAlarmVolume}%</output></span><input name="nightAlarmVolume" type="range" min="0" max="100" step="1" value="${preferences.nightAlarmVolume}" data-output="night-alarm-output" /></label>
        <label class="range-setting"><span><strong>${tr('Volumen nocturno')}</strong><output id="night-media-output">${preferences.nightMediaVolume}%</output></span><input name="nightMediaVolume" type="range" min="0" max="100" step="1" value="${preferences.nightMediaVolume}" data-output="night-media-output" /></label>
      </fieldset>
      <button class="primary-button" type="submit">${tr('Guardar en la tablet')}</button>
      <small class="muted">${tr('Los ajustes diurnos se conservan y se recuperan automáticamente al terminar el horario.')}</small>
    </form>`
}

function feedbackLabel(type) {
  return tr(type === 'error' ? 'Error' : type === 'feature' ? 'Nueva función' : 'Mejora')
}

function feedbackStatus(report) {
  if (report.status === 'sent') return language() === 'en' ? 'Sent to developer' : 'Enviado al desarrollador'
  if (report.status === 'seen') return language() === 'en' ? 'Seen by developer' : 'Visto por el desarrollador'
  if (report.status === 'in_progress') return language() === 'en' ? 'In progress' : 'En desarrollo'
  if (report.status === 'implemented') return language() === 'en' ? 'Implemented' : 'Implementado'
  if (report.status === 'closed') return language() === 'en' ? 'Closed' : 'Cerrado'
  if (report.status === 'failed') return language() === 'en' ? 'Not sent' : 'Sin enviar'
  return ''
}

function feedbackProgress(report) {
  const steps = [
    ['sent', language() === 'en' ? 'Sent' : 'Enviado'],
    ['seen', language() === 'en' ? 'Seen' : 'Visto'],
    ['in_progress', language() === 'en' ? 'In progress' : 'En desarrollo'],
    ['implemented', language() === 'en' ? 'Implemented' : 'Implementado'],
  ]
  const current = steps.findIndex(([status]) => status === report.status)
  return `<div class="feedback-progress" aria-label="${language() === 'en' ? 'Feedback progress' : 'Progreso del comentario'}">${steps.map(([status, label], index) => `<span class="${index < current ? 'done' : index === current ? 'current' : ''}" title="${status}">${label}</span>`).join('')}</div>`
}

function feedbackLink(report) {
  if (!String(report.githubIssueUrl ?? '').startsWith('https://github.com/')) return ''
  return `<a class="feedback-link" href="${escapeHtml(report.githubIssueUrl)}" target="_blank" rel="noopener noreferrer">${tr('Ver en GitHub')} · #${Number(report.githubIssueNumber)}</a>`
}

function renderFeedback() {
  return `${title('Comentarios y mejoras', 'Comunica errores, sugerencias o nuevas funciones')}
    <div class="card feedback-notice"><strong>${tr('Cómo funciona')}</strong><p>${tr('El comentario se guarda en la tablet y se publica como incidencia en GitHub, donde cualquiera puede leerlo. Aquí verás si está enviado, visto, en desarrollo o implementado.')}</p></div>
    <form id="feedback-form" class="card form-grid" data-language="${language()}">
      <label>${tr('Tipo')}<select name="type" required><option value="error">${tr('Error')}</option><option value="improvement">${tr('Mejora')}</option><option value="feature">${tr('Nueva función')}</option></select></label>
      <label>${tr('Importancia')}<select name="priority" required><option value="normal">${tr('Normal')}</option><option value="low">${tr('Baja')}</option><option value="high">${tr('Alta')}</option><option value="blocking">${tr('Bloqueante')}</option></select></label>
      <label class="full">${tr('Título')}<input name="title" maxlength="100" placeholder="${tr('Resumen breve')}" required /></label>
      <label class="full">${tr('Apartado afectado')}<select name="area" required>${['Inicio', 'Calendario', 'Reloj', 'Tiempo', 'Notas', 'Galería', 'Asistente', 'Ajustes', 'Administración móvil', 'Actualizaciones', 'Otro'].map((area) => `<option value="${area}">${tr(area)}</option>`).join('')}</select></label>
      <label class="full">${tr('Descripción')}<textarea name="description" maxlength="4000" placeholder="${tr('Explica qué ocurre o qué te gustaría mejorar')}" required></textarea></label>
      <label class="privacy-check full"><input name="privacyAccepted" type="checkbox" required /><span>${tr('He revisado el texto: será público y no contiene datos personales.')}</span></label>
      <button class="primary-button full" type="submit">${tr('Enviar comentario')}</button>
    </form>
    <div id="feedback-list" class="item-list">${renderFeedbackList()}</div>`
}

function renderFeedbackList() {
  return `${feedbackReports.length ? feedbackReports.map((report) => { const statusLabel = feedbackStatus(report); return `<article class="item feedback-item"><div class="item-row"><div><strong>[${feedbackLabel(report.type)}] ${escapeHtml(report.title)}</strong><br><small>${escapeHtml(report.area)} · ${new Date(report.createdAt).toLocaleString(locale())}</small>${statusLabel ? `<span class="feedback-status status-${escapeHtml(report.status)}">${escapeHtml(statusLabel)}</span>` : ''}</div></div>${report.status === 'closed' ? '' : feedbackProgress(report)}${report.status === 'pending' ? `<p class="delivery-message">${tr('Guardado en la tablet; todavía no se ha enviado.')}</p>` : ''}${report.lastError ? `<p class="delivery-message error">${escapeHtml(report.lastError)}</p>` : ''}<div class="actions">${report.status === 'pending' || report.status === 'failed' ? `<button data-action="retry-feedback" data-id="${report.id}">${tr(report.status === 'failed' ? 'Reintentar envío' : 'Enviar ahora')}</button>` : ''}${report.githubIssueNumber && report.status !== 'implemented' ? `<button data-action="refresh-feedback" data-id="${report.id}">${tr('Actualizar estado')}</button>` : ''}${feedbackLink(report)}</div></article>` }).join('') : `<div class="empty card">${tr('Todavía no has enviado ningún comentario desde este dispositivo.')}</div>`}`
}

async function loadPhoto(photo, container) {
  try {
    const response = await fetch(`/api/photos/${encodeURIComponent(photo.id)}`, { headers: { Authorization: `Bearer ${credential}` } })
    if (!response.ok) throw new Error()
    const url = URL.createObjectURL(await response.blob())
    photoUrls.push(url)
    const image = container.querySelector(`[data-photo-id="${CSS.escape(photo.id)}"]`)
    if (image) image.src = url
  } catch { }
}

function renderPhotos() {
  const photos = dashboard.galleryPhotos.filter((photo) => !photo.deletedAt)
  const html = `${title('Fotos', 'Sube y visualiza imágenes guardadas en la tablet')}
    <form id="photo-form" class="upload-box"><label>${tr('Elegir fotografías')}<input name="photos" type="file" accept="image/*" multiple required /></label><button class="primary-button" type="submit">${tr('Subir a la tablet')}</button><small class="muted">${tr('El límite depende del almacenamiento libre de la tablet. El borrado se realiza desde la propia tablet.')}</small></form>
    <div class="photo-grid">${photos.map((photo) => `<figure class="photo"><img data-photo-id="${photo.id}" alt="${escapeHtml(photo.name)}" /><span>${escapeHtml(photo.name)}</span></figure>`).join('') || `<div class="empty card">${tr('No hay fotos guardadas.')}</div>`}</div>`
  window.setTimeout(() => photos.forEach((photo) => void loadPhoto(photo, editorContent)), 0)
  return html
}

// Si la tablet cambia mientras se rellenan estos formularios, se conservan tal cual.
function findDraftForms() {
  return ['note-form', 'note-edit-form', 'alarm-form', 'timer-form', 'weather-form', 'photo-form', 'night-settings-form']
    .map((id) => document.getElementById(id))
    .filter((form) => form && [...form.elements].some((field) => field.type === 'checkbox' ? field.checked !== field.defaultChecked : 'defaultValue' in field && field.value !== field.defaultValue))
}

function render() {
  if (!dashboard) return
  translateShell()
  // El formulario no se vuelve a crear: se perdería el texto a medio escribir y el teclado.
  if (activeTab === 'feedback' && document.querySelector('#feedback-form')?.dataset.language === language()) {
    document.querySelector('#feedback-list').innerHTML = renderFeedbackList()
    setConnection(online, tr(online ? 'Sincronización activa' : 'Sin conexión'))
    return
  }
  photoUrls.forEach((url) => URL.revokeObjectURL(url))
  photoUrls = []
  const views = { overview: renderOverview, notes: renderNotes, calendar: renderCalendar, clock: renderClock, weather: renderWeather, photos: renderPhotos, layout: renderLayout, settings: renderSettings, feedback: renderFeedback }
  const drafts = renderedLanguage === language() ? findDraftForms() : []
  const focused = document.activeElement
  renderedLanguage = language()
  editorContent.innerHTML = (views[activeTab] ?? views.overview)()
  drafts.forEach((draft) => {
    document.getElementById(draft.id)?.replaceWith(draft)
    if (draft.isConnected && draft.contains(focused)) focused.focus({ preventScroll: true })
  })
  setConnection(online, tr(online ? 'Sincronización activa' : 'Sin conexión'))
}

async function handleSubmit(event) {
  event.preventDefault()
  if (!online || !dashboard || savingState) return
  const form = event.target
  const data = new FormData(form)
  if (form.id === 'note-form') {
    const now = new Date().toISOString()
    dashboard.notes.push({ id: localId(), type: 'text', title: data.get('title'), content: data.get('content'), drawing: [], drawingPosition: 'below', drawingVisible: true, color: 'violet', pinned: false, reminderAt: null, archived: false, createdAt: now, updatedAt: now })
    await saveState(tr('Nota creada'), dashboard, form)
  } else if (form.id === 'note-edit-form') {
    const note = dashboard.notes.find((item) => item.id === noteEditing?.id && !item.archived)
    if (!note) { toast(tr('La nota ya no está en la tablet. Copia tu texto si quieres conservarlo.')); return }
    if (note.title !== noteEditing.title || note.content !== noteEditing.content) {
      noteEditing = structuredClone(note)
      render()
      toast(tr('La nota ha cambiado en la tablet. Pulsa «Guardar nota» otra vez para usar tu texto.'))
      return
    }
    const edited = { ...note, title: data.get('title'), content: String(data.get('content')).replaceAll('\r\n', '\n'), updatedAt: new Date().toISOString() }
    if (await saveState(tr('Nota guardada'), { ...dashboard, notes: dashboard.notes.map((item) => item.id === note.id ? edited : item) }, form)) {
      noteEditing = null
      render()
    }
  } else if (form.id === 'calendar-form') {
    if (savingState) return
    const title = String(data.get('title') ?? '').trim()
    const type = data.get('type')
    const date = data.get('date')
    const endDate = data.get('endDate')
    const allDay = data.has('allDay')
    const startTime = allDay && !validTime(data.get('startTime')) ? '09:00' : data.get('startTime')
    const endTime = allDay && !validTime(data.get('endTime')) ? '10:00' : data.get('endTime')
    if (!title || !date || !endDate || endDate < date || (!allDay && (!validTime(startTime) || !validTime(endTime) || (date === endDate && (endTime < startTime || (type === 'event' && endTime === startTime)))))) {
      toast(tr('Escribe un título y revisa que el fin sea posterior al inicio.'))
      return
    }
    const previous = calendarEditing && dashboard.calendarEvents.find((item) => item.id === calendarEditing.id)
    if (calendarEditing && (!previous || !isLocalEvent(previous) || !sameRevision(previous, calendarEditing))) {
      toast(tr('El evento ha cambiado en la tablet. Cancela y vuelve a abrirlo.'))
      return
    }
    const now = new Date().toISOString()
    const reminders = [...form.querySelectorAll('[data-reminder-id]')].map((row) => ({ id: row.dataset.reminderId, date: row.querySelector('[name="reminderDate"]').value, time: row.querySelector('[name="reminderTime"]').value }))
    if (reminders.some((reminder) => !reminder.date || !validTime(reminder.time))) return
    const item = { ...(previous || { id: localId(), createdAt: now, color: 'sun' }), source: 'local', accountId: null, calendarId: null, externalId: null, externalVersion: null, syncStatus: 'local', type, recurrence: data.get('recurrence'), completed: type === 'task' && Boolean(previous?.completed), title, date, endDate, startTime, endTime, allDay, timeZone: previous?.timeZone || tabletTimeZone, location: data.get('location'), notes: data.get('notes'), reminders, updatedAt: now }
    const sendTo = type === 'event' ? data.getAll('sendTo') : []
    delete item.sendError
    if (sendTo.length) item.sendTo = sendTo
    else delete item.sendTo
    const calendarEvents = previous ? dashboard.calendarEvents.map((event) => event.id === previous.id ? item : event) : [...dashboard.calendarEvents, item]
    if (await saveState(tr('Calendario actualizado'), { ...dashboard, calendarEvents })) {
      calendarEditing = null
      calendarFormDirty = false
      render()
    }
  } else if (form.id === 'alarm-form') {
    dashboard.alarms.push({ id: localId(), label: data.get('label'), time: data.get('time'), enabled: true, weekdays: [1,2,3,4,5,6,7], soundName: 'Sonido predeterminado', soundUri: null, createdAt: new Date().toISOString() })
    await saveState(tr('Alarma creada'), dashboard, form)
  } else if (form.id === 'timer-form') {
    const durationSeconds = Number(data.get('minutes')) * 60
    dashboard.timers.push({ id: localId(), label: data.get('label'), durationSeconds, remainingSeconds: durationSeconds, endsAt: null, createdAt: new Date().toISOString() })
    await saveState(tr('Temporizador añadido'), dashboard, form)
  } else if (form.id === 'weather-form') {
    const city = String(data.get('name') ?? '').trim()
    toast(tr('Buscando {{name}}…', { name: city }))
    const url = new URL('https://geocoding-api.open-meteo.com/v1/search')
    url.searchParams.set('name', city)
    url.searchParams.set('count', '1')
    url.searchParams.set('language', language())
    url.searchParams.set('format', 'json')
    const response = await fetch(url)
    if (!response.ok) throw new Error(tr('No se pudo buscar la ciudad.'))
    const result = (await response.json()).results?.[0]
    if (!result || !Number.isFinite(result.latitude) || !Number.isFinite(result.longitude)) throw new Error(tr('No se encontró esa ciudad.'))
    const resultId = result.id ?? `${result.latitude}-${result.longitude}`
    const location = { id: `open-meteo-${resultId}`, name: result.name, region: result.admin1 ?? '', country: result.country ?? '', latitude: result.latitude, longitude: result.longitude, timezone: result.timezone ?? 'auto' }
    if (dashboard.weatherLocations.some((item) => item.id === location.id)) throw new Error(tr('Esa ciudad ya está añadida.'))
    dashboard.weatherLocations.push(location)
    if (!dashboard.homeWeatherLocationId) dashboard.homeWeatherLocationId = location.id
    if (!dashboard.selectedWeatherLocationId) dashboard.selectedWeatherLocationId = location.id
    await saveState(tr('Ubicación añadida'), dashboard, form)
  } else if (form.id === 'photo-form') {
    if (uploadingPhotos) return
    const files = [...form.querySelector('[name="photos"]').files]
    const submit = form.querySelector('[type=submit]')
    uploadingPhotos = true
    submit.disabled = true
    try {
      for (const file of files) {
        if (uploadedPhotos.has(file)) continue // Ya se subió antes de que fallara otra.
        toast(tr('Subiendo {{name}}…', { name: file.name }))
        await api('/api/photos', { method: 'POST', headers: { 'Content-Type': file.type || 'image/jpeg', 'X-File-Name': encodeURIComponent(file.name) }, body: file })
        uploadedPhotos.add(file)
      }
    } finally {
      uploadingPhotos = false
      submit.disabled = false
    }
    uploadedPhotos = new WeakSet()
    form.reset()
    await loadState(true)
    toast(files.length === 1 ? tr('Foto guardada en la tablet') : tr('{{count}} fotos guardadas en la tablet', { count: files.length }))
  } else if (form.id === 'night-settings-form') {
    const start = form.elements.nightModeStart.value
    const end = form.elements.nightModeEnd.value
    if (!validTime(start) || !validTime(end)) throw new Error(tr('El horario nocturno no es válido.'))
    Object.assign(dashboard.preferences, {
      nightModeEnabled: form.elements.nightModeEnabled.checked,
      nightModeStart: start,
      nightModeEnd: end,
      nightBrightness: clampNumber(form.elements.nightBrightness.value, 1, 30, 5),
      nightAlarmVolume: clampNumber(form.elements.nightAlarmVolume.value, 0, 100, 30),
      nightMediaVolume: clampNumber(form.elements.nightMediaVolume.value, 0, 100, 12),
    })
    await saveState(tr('Modo nocturno actualizado en la tablet'), dashboard, form)
  } else if (form.id === 'feedback-form') {
    if (sendingFeedback) return
    const payload = {
      type: data.get('type'),
      priority: data.get('priority'),
      title: data.get('title'),
      area: data.get('area'),
      description: data.get('description'),
      privacyAccepted: data.get('privacyAccepted') === 'on',
    }
    const submit = form.querySelector('[type=submit]')
    sendingFeedback = true
    submit.disabled = true
    submit.textContent = tr('Enviando…')
    let result
    try {
      result = await api('/api/feedback', { method: 'POST', body: JSON.stringify(payload) })
    } finally {
      sendingFeedback = false
      submit.disabled = false
      submit.textContent = tr('Enviar comentario')
    }
    feedbackCheckedAt.set(result.report.id, Date.now())
    feedbackReports.unshift(result.report)
    form.reset()
    render()
    toast(result.report.githubIssueNumber ? `${language() === 'en' ? 'Feedback sent' : 'Comentario enviado'} · #${result.report.githubIssueNumber}` : tr(result.report.status === 'failed' ? 'Guardado, pero el envío ha fallado' : 'Guardado en la tablet; todavía no se ha enviado.'))
  }
}

function discardNoteEdit() {
  const form = document.querySelector('#note-edit-form')
  if (!form) { noteEditing = null; return true }
  const changed = [...form.querySelectorAll('input, textarea')].some((field) => field.value !== field.defaultValue)
  if (changed && !confirm(tr('¿Descartar los cambios de la nota?'))) return false
  form.remove()
  noteEditing = null
  return true
}

async function handleAction(event) {
  const control = event.target.closest('[data-action]')
  if (!control || !online || !dashboard || savingState) return
  const action = control.dataset.action
  const id = control.dataset.id
  if (action === 'retry-feedback' || action === 'refresh-feedback') {
    const operation = action === 'retry-feedback' ? 'retry' : 'refresh'
    const result = await api(`/api/feedback/${encodeURIComponent(id)}/${operation}`, { method: 'POST' })
    const previous = feedbackReports.find((item) => item.id === id)?.status
    feedbackCheckedAt.set(id, Date.now())
    replaceFeedback(result.report)
    const label = feedbackStatus(result.report)
    if (result.report.status === 'failed') toast(tr('Guardado, pero el envío ha fallado'))
    else if (result.report.status === previous) toast(language() === 'en' ? `No news: still “${label}”.` : `Sin novedades: sigue en «${label}».`)
    else toast(language() === 'en' ? `Your feedback status changed to “${feedbackStatus(result.report)}”.` : `Se ha cambiado el estado de tu comentario a «${feedbackStatus(result.report)}».`)
    return
  } else if (action === 'edit-note') {
    const note = dashboard.notes.find((item) => item.id === id)
    if (!note || note.type === 'drawing') return
    if (!discardNoteEdit()) return
    noteEditing = structuredClone(note)
    render()
    editorContent.querySelector('#note-edit-form').scrollIntoView?.({ block: 'start' })
    return
  } else if (action === 'cancel-note-edit') {
    control.closest('form').remove()
    noteEditing = null
    render()
    return
  } else if (action === 'pin-note') {
    const note = dashboard.notes.find((item) => item.id === id); if (note) { note.pinned = !note.pinned; note.updatedAt = new Date().toISOString() }
  } else if (action === 'archive-note') {
    const note = dashboard.notes.find((item) => item.id === id); if (note) { note.archived = true; note.updatedAt = new Date().toISOString() }
  } else if (action === 'delete-note') {
    if (!confirm(tr('¿Eliminar esta nota?'))) return
    dashboard.notes = dashboard.notes.filter((item) => item.id !== id)
  } else if (action === 'cancel-calendar-edit') {
    calendarEditing = null
    calendarFormDirty = false
    render()
    return
  } else if (action === 'add-calendar-reminder') {
    const form = control.closest('form')
    const date = form.elements.date.value
    const time = form.elements.startTime.value
    form.querySelector('#calendar-reminder-list').insertAdjacentHTML('beforeend', reminderFields({ id: localId(), date, time }))
    calendarFormDirty = true
    return
  } else if (action === 'remove-calendar-reminder') {
    control.closest('[data-reminder-id]').remove()
    calendarFormDirty = true
    return
  } else if (action === 'edit-event') {
    const item = dashboard.calendarEvents.find((eventItem) => eventItem.id === id)
    if (!item || !isLocalEvent(item)) return
    if (calendarFormDirty && !confirm(tr('¿Descartar los cambios del evento?'))) return
    calendarEditing = structuredClone(item)
    calendarFormDirty = true
    render()
    editorContent.querySelector('#calendar-form').scrollIntoView?.({ block: 'start' })
    return
  } else if (action === 'toggle-event' || action === 'delete-event') {
    const item = dashboard.calendarEvents.find((eventItem) => eventItem.id === id)
    if (!item || !isLocalEvent(item) || savingState) return
    if (calendarFormDirty) { toast(tr('Guarda o cancela el editor primero.')); return }
    if (action === 'delete-event' && !confirm(tr('¿Eliminar este elemento del calendario?'))) return
    const calendarEvents = action === 'delete-event' ? dashboard.calendarEvents.filter((event) => event.id !== id) : dashboard.calendarEvents.map((event) => event.id === id ? { ...event, completed: !event.completed, updatedAt: new Date().toISOString() } : event)
    await saveState(tr('Calendario actualizado'), { ...dashboard, calendarEvents })
    return
  } else if (action === 'toggle-alarm') {
    const alarm = dashboard.alarms.find((item) => item.id === id); if (alarm) alarm.enabled = !alarm.enabled
  } else if (action === 'delete-alarm') {
    if (!confirm(tr('¿Eliminar esta alarma?'))) return
    dashboard.alarms = dashboard.alarms.filter((item) => item.id !== id)
  } else if (action === 'delete-timer') {
    dashboard.timers = dashboard.timers.filter((item) => item.id !== id)
  } else if (action === 'home-weather') {
    dashboard.homeWeatherLocationId = id; dashboard.selectedWeatherLocationId = id
  } else if (action === 'delete-weather') {
    dashboard.weatherLocations = dashboard.weatherLocations.filter((item) => item.id !== id)
    if (dashboard.homeWeatherLocationId === id) dashboard.homeWeatherLocationId = dashboard.weatherLocations[0]?.id ?? null
    if (dashboard.selectedWeatherLocationId === id) dashboard.selectedWeatherLocationId = dashboard.homeWeatherLocationId
  } else if (action === 'toggle-page') {
    const enabled = new Set(dashboard.preferences.enabledPageIds)
    if (control.checked) enabled.add(id)
    else enabled.delete(id)
    enabled.add('dashboard')
    dashboard.preferences.enabledPageIds = [...enabled]
  } else if (action === 'toggle-widget') {
    const widget = dashboard.widgets.find((item) => item.id === id); if (widget) widget.visible = control.checked
  } else return
  await saveState()
}

async function beginPairing() {
  const button = document.querySelector('#pair-button')
  const message = document.querySelector('#pair-message')
  const name = document.querySelector('#device-name').value.trim()
  if (!name) { message.textContent = tr('Escribe un nombre para reconocer este móvil.'); return }
  button.disabled = true
  message.textContent = tr('Enviando solicitud a la tablet…')
  try {
    const result = await fetch('/api/pair/request', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify({ pairingToken, deviceName: name, userAgent: navigator.userAgent }) })
    const body = await result.json()
    if (!result.ok) throw new Error(body.error)
    message.textContent = tr('Solicitud enviada. Acéptala físicamente en la tablet.')
    const pollUntil = Date.now() + PAIRING_POLL_LIMIT_MS
    let polling = false
    const poll = window.setInterval(async () => {
      if (polling) return
      polling = true
      try {
        let response
        let status
        try {
          response = await fetch(`/api/pair/request/${encodeURIComponent(body.requestId)}?pairingToken=${encodeURIComponent(pairingToken)}`)
          status = await response.json()
        } catch {
          // Un corte de red no anula la solicitud: la tablet puede aceptarla mientras tanto.
          if (Date.now() >= pollUntil) throw new Error(tr('La solicitud ha caducado. Genera otro QR.'))
          message.textContent = tr('Sin conexión con la tablet. Reintentando…')
          return
        }
        if (!response.ok) throw new Error(status.error)
        if (status.status === 'approved' && status.credential) {
          window.clearInterval(poll)
          credential = status.credential
          localStorage.setItem(STORAGE_TOKEN, credential)
          history.replaceState({}, '', '/')
          showOnly('app')
          await loadState(true)
          connectSocket()
          toast(tr('Móvil vinculado correctamente'))
        } else if (status.status === 'rejected' || status.status === 'expired') {
          window.clearInterval(poll)
          button.disabled = false
          message.textContent = tr(status.status === 'rejected' ? 'La solicitud se ha rechazado.' : 'La solicitud ha caducado. Genera otro QR.')
        } else {
          message.textContent = tr('Solicitud enviada. Acéptala físicamente en la tablet.')
        }
      } catch (error) {
        window.clearInterval(poll)
        button.disabled = false
        message.textContent = error.message
      } finally {
        polling = false
      }
    }, 1200)
  } catch (error) {
    button.disabled = false
    message.textContent = error.message
  }
}

tabs.forEach((tab) => tab.addEventListener('click', () => {
  if (activeTab === 'calendar' && tab.dataset.tab === 'calendar') return
  if (activeTab === 'calendar' && tab.dataset.tab !== 'calendar') {
    if (calendarFormDirty && !confirm(tr('¿Descartar los cambios del evento?'))) return
    calendarEditing = null; calendarFormDirty = false
  }
  if (activeTab === 'notes' && tab.dataset.tab !== 'notes' && !discardNoteEdit()) return
  activeTab = tab.dataset.tab
  tabs.forEach((candidate) => {
    candidate.classList.toggle('active', candidate === tab)
    if (candidate === tab) candidate.setAttribute('aria-current', 'page')
    else candidate.removeAttribute('aria-current')
  })
  render()
  if (activeTab === 'feedback') void loadFeedback(true).catch(() => {})
}))
editorContent.addEventListener('submit', (event) => void handleSubmit(event).catch((error) => toast(error instanceof Error ? error.message : tr('No se pudo completar la operación.'))))
editorContent.addEventListener('click', (event) => void handleAction(event).catch((error) => toast(error instanceof Error ? error.message : tr('No se pudo completar la operación.'))))
editorContent.addEventListener('change', (event) => void handleAction(event).catch((error) => toast(error instanceof Error ? error.message : tr('No se pudo completar la operación.'))))
editorContent.addEventListener('input', (event) => {
  if (event.target.form?.id === 'calendar-form') calendarFormDirty = true
  const outputId = event.target.dataset?.output
  if (!outputId) return
  const output = document.getElementById(outputId)
  if (output) output.textContent = `${event.target.value}%`
})
editorContent.addEventListener('change', (event) => {
  if (event.target.form?.id === 'calendar-form') {
    calendarFormDirty = true
    const form = event.target.form
    if (event.target.name === 'allDay') form.querySelectorAll('.calendar-time-field').forEach((label) => {
      label.hidden = event.target.checked
      label.querySelector('input').required = !event.target.checked
    })
    if (event.target.name === 'date' || event.target.name === 'startTime') shiftCalendarReminders(form, event.target)
    if (event.target.name === 'date' && form.elements.endDate.value < event.target.value) form.elements.endDate.value = event.target.value
    if (event.target.name === 'type' && form.querySelector('.calendar-publish')) {
      const canPublish = event.target.value === 'event'
      form.querySelector('.calendar-publish').hidden = !canPublish
      form.querySelector('.calendar-local-only').hidden = canPublish
    }
    if (event.target.name === 'type' && event.target.value === 'birthday' && form.elements.recurrence.value === 'none') form.elements.recurrence.value = 'yearly'
  }
  if (event.target.name !== 'nightModeEnabled') return
  const fieldset = event.target.form?.querySelector('fieldset')
  if (fieldset) fieldset.disabled = !event.target.checked
})
refreshButton.addEventListener('click', () => {
  if (!credential) { location.reload(); return }
  void loadState().then(() => activeTab === 'feedback' ? loadFeedback(true) : undefined).catch(() => {})
})
document.querySelector('#pair-button').addEventListener('click', () => void beginPairing())

async function boot() {
  if ('serviceWorker' in navigator && location.protocol === 'https:') void navigator.serviceWorker.register('/sw.js?v=21').catch(() => {})
  if (!credential && pairingToken) {
    showOnly('pair')
    setConnection(false, tr('Pendiente de autorización'))
    return
  }
  if (!credential) {
    showOnly('locked')
    setConnection(false, tr('No autorizado'))
    return
  }
  showOnly('app')
  try {
    await loadState(true)
    if (pairingToken) history.replaceState({}, '', '/')
  } catch { }
  if (!credential && pairingToken) {
    // La credencial guardada estaba revocada: el QR recién escaneado permite volver a vincular.
    showOnly('pair')
    setConnection(false, tr('Pendiente de autorización'))
    return
  }
  if (credential) connectSocket()
}

void boot()
