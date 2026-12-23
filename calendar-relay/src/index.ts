import { connectionSuccessPage } from './connectionSuccess'

interface Env {
  DB: D1Database
  PUBLIC_BASE_URL: string
  GOOGLE_CLIENT_ID: string
  GOOGLE_CLIENT_SECRET: string
  MICROSOFT_CLIENT_ID: string
  MICROSOFT_CLIENT_SECRET: string
  TOKEN_ENCRYPTION_KEY: string
}

type Provider = 'google' | 'outlook'
type Json = Record<string, unknown>
type Tokens = { access_token: string; refresh_token?: string; expires_at: number }

const corsHeaders = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS' }
const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { ...corsHeaders, 'Cache-Control': 'no-store' } })
const publicPage = (title: string, content: string) => new Response(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Pablo Tablet Calendar</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:760px;margin:0 auto;padding:32px 20px;color:#172033}h1,h2{line-height:1.2}a{color:#075ec9}footer{margin-top:48px;padding-top:20px;border-top:1px solid #d9deea;color:#536079}</style></head>
<body><header><a href="/">Pablo Tablet Calendar</a></header><main><h1>${title}</h1>${content}</main>
<footer><a href="/privacy">Privacidad</a> · <a href="/terms">Condiciones de uso</a> · Contacto: <a href="mailto:phghorcajada@gmail.com">phghorcajada@gmail.com</a></footer></body></html>`, {
  headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
})
const publicPages: Record<string, () => Response> = {
  '/': () => publicPage('Calendarios en Pablo Tablet', '<p>Esta integración permite conectar voluntariamente una cuenta de Google Calendar o Microsoft Outlook con Pablo Tablet. La tablet combina esos calendarios con su calendario local y puede sincronizar los cambios que el usuario decida realizar.</p><p>La conexión es opcional: la aplicación funciona también sin cuentas externas o con un solo proveedor.</p><h2>Control del usuario</h2><p>El usuario elige qué cuenta conectar y puede desconectarla o revocar su autorización en cualquier momento.</p>'),
  '/privacy': () => publicPage('Política de privacidad', '<p><strong>Última actualización:</strong> 12 de octubre de 2026.</p><h2>Datos utilizados</h2><p>La integración accede al nombre, correo electrónico, calendarios y eventos autorizados por el usuario. Utiliza estos datos exclusivamente para mostrar y sincronizar calendarios en Pablo Tablet.</p><h2>Almacenamiento y seguridad</h2><p>Los tokens de acceso se guardan cifrados en la infraestructura de Cloudflare. La tablet recibe una credencial revocable y no almacena los secretos OAuth de Google ni Microsoft.</p><h2>Uso y comunicación de datos</h2><p>No vendemos datos personales, no los utilizamos para publicidad y no los compartimos con terceros salvo Google, Microsoft y Cloudflare en la medida necesaria para prestar la sincronización solicitada.</p><h2>Conservación y eliminación</h2><p>Los datos de conexión se conservan mientras la cuenta permanezca vinculada. El usuario puede desconectarla desde la aplicación o revocar el permiso desde su cuenta de Google o Microsoft. Para solicitar la eliminación de una conexión, puede escribir a <a href="mailto:phghorcajada@gmail.com">phghorcajada@gmail.com</a>.</p><h2>Uso limitado de datos de Google</h2><p>El uso de la información recibida de las APIs de Google cumple la Política de datos de usuario de los servicios de API de Google, incluidos sus requisitos de uso limitado.</p>'),
  '/terms': () => publicPage('Condiciones de uso', '<p><strong>Última actualización:</strong> 12 de octubre de 2026.</p><p>Pablo Tablet Calendar es una función personal de sincronización de calendarios. Su uso es opcional y requiere que el usuario autorice expresamente cada proveedor conectado.</p><h2>Acceso al calendario</h2><p>Los permisos concedidos permiten leer, crear, modificar y eliminar eventos cuando el usuario realiza esas acciones desde Pablo Tablet. El usuario es responsable de revisar los cambios sincronizados y puede revocar el acceso en cualquier momento.</p><h2>Disponibilidad</h2><p>El servicio se proporciona sin garantía de disponibilidad ininterrumpida. Las conexiones pueden requerir una nueva autorización si Google, Microsoft o el usuario revocan o caducan las credenciales.</p><h2>Contacto</h2><p>Para consultas sobre estas condiciones, escribe a <a href="mailto:phghorcajada@gmail.com">phghorcajada@gmail.com</a>.</p>'),
}
const random = () => crypto.randomUUID() + crypto.randomUUID().replaceAll('-', '')
const bytes = (value: string) => new TextEncoder().encode(value)
const hex = (buffer: ArrayBuffer) => [...new Uint8Array(buffer)].map((value) => value.toString(16).padStart(2, '0')).join('')
const hash = async (value: string) => hex(await crypto.subtle.digest('SHA-256', bytes(value)))
const b64 = (value: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(value)))
const unb64 = (value: string) => Uint8Array.from(atob(value), (character) => character.charCodeAt(0))
const b64url = (value: ArrayBuffer) => b64(value).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')

async function encryptionKey(env: Env) {
  return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', bytes(env.TOKEN_ENCRYPTION_KEY)), 'AES-GCM', false, ['encrypt', 'decrypt'])
}

async function encrypt(env: Env, value: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await encryptionKey(env), bytes(JSON.stringify(value)))
  return `${b64(iv)}.${b64(encrypted)}`
}

async function decrypt<T>(env: Env, value: string): Promise<T> {
  const [iv, payload] = value.split('.')
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await encryptionKey(env), unb64(payload))
  return JSON.parse(new TextDecoder().decode(decrypted)) as T
}

const providerConfig = (env: Env, provider: Provider) => provider === 'google' ? {
  clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET,
  auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token',
  scope: 'openid email profile https://www.googleapis.com/auth/calendar',
} : {
  clientId: env.MICROSOFT_CLIENT_ID, clientSecret: env.MICROSOFT_CLIENT_SECRET,
  auth: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
  scope: 'openid offline_access User.Read Calendars.ReadWrite',
}

function authorizationUrl(env: Env, provider: Provider, state: string, codeChallenge: string) {
  const config = providerConfig(env, provider)
  const query = new URLSearchParams({ client_id: config.clientId, redirect_uri: `${env.PUBLIC_BASE_URL}/oauth/${provider}/callback`, response_type: 'code', scope: config.scope, state, code_challenge: codeChallenge, code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent' })
  return `${config.auth}?${query}`
}

async function exchangeCode(env: Env, provider: Provider, code: string, codeVerifier: string): Promise<Tokens> {
  const config = providerConfig(env, provider)
  const response = await fetch(config.token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, code, code_verifier: codeVerifier, redirect_uri: `${env.PUBLIC_BASE_URL}/oauth/${provider}/callback`, grant_type: 'authorization_code' }) })
  const payload = await response.json<Json>()
  if (!response.ok || typeof payload.access_token !== 'string') throw new Error(typeof payload.error_description === 'string' ? payload.error_description : 'No se pudo obtener el token OAuth.')
  return { access_token: payload.access_token, refresh_token: typeof payload.refresh_token === 'string' ? payload.refresh_token : undefined, expires_at: Date.now() + Number(payload.expires_in ?? 3600) * 1000 }
}

async function refreshTokens(env: Env, provider: Provider, current: Tokens): Promise<Tokens> {
  if (current.expires_at > Date.now() + 60_000) return current
  if (!current.refresh_token) throw new Error('La cuenta necesita volver a autorizarse.')
  const config = providerConfig(env, provider)
  const response = await fetch(config.token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, refresh_token: current.refresh_token, grant_type: 'refresh_token', scope: config.scope }) })
  const payload = await response.json<Json>()
  if (!response.ok || typeof payload.access_token !== 'string') throw new Error('No se pudo renovar la autorización.')
  return { access_token: payload.access_token, refresh_token: typeof payload.refresh_token === 'string' ? payload.refresh_token : current.refresh_token, expires_at: Date.now() + Number(payload.expires_in ?? 3600) * 1000 }
}

async function providerProfile(provider: Provider, accessToken: string) {
  const url = provider === 'google' ? 'https://openidconnect.googleapis.com/v1/userinfo' : 'https://graph.microsoft.com/v1.0/me?$select=displayName,mail,userPrincipalName'
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } })
  const value = await response.json<Json>()
  if (!response.ok) throw new Error('No se pudo leer el perfil de la cuenta.')
  return provider === 'google'
    ? { email: String(value.email ?? ''), displayName: String(value.name ?? value.email ?? '') }
    : { email: String(value.mail ?? value.userPrincipalName ?? ''), displayName: String(value.displayName ?? value.mail ?? '') }
}

class ProviderError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

async function providerFetch(url: string, token: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init?.headers ?? {}) } })
  if (!response.ok) {
    const payload = await response.json<Json>().catch(() => ({} as Json))
    const detail = string(object(payload.error).message, string(payload.error_description))
    throw new ProviderError(response.status, detail || `El proveedor de calendario respondió ${response.status}.`)
  }
  return response
}

const object = (value: unknown): Json => value && typeof value === 'object' ? value as Json : {}
const string = (value: unknown, fallback = '') => typeof value === 'string' ? value : fallback
const date = (value: string) => value.slice(0, 10)
const time = (value: string) => value.includes('T') ? value.slice(11, 16) : '00:00'
const offsetDate = (value: unknown, days = 1) => {
  const result = new Date(`${String(value)}T12:00:00Z`)
  result.setUTCDate(result.getUTCDate() + days)
  return result.toISOString().slice(0, 10)
}
const calendarColor = (provider: Provider, value: unknown) => {
  const raw = JSON.stringify(value ?? '').toLowerCase()
  if (raw.includes('green') || raw.includes('teal') || raw.includes('#0b8043')) return 'mint'
  if (raw.includes('red') || raw.includes('orange') || raw.includes('#d50000')) return 'coral'
  if (raw.includes('yellow') || raw.includes('#f6bf26')) return 'sun'
  return provider === 'google' ? 'blue' : 'mint'
}
const outlookWeekday = (value: unknown) => ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][new Date(`${String(value)}T12:00:00Z`).getUTCDay()]
const reminderBefore = (dateValue: string, timeValue: string, minutes: number, id: string) => {
  const value = new Date(`${dateValue}T${timeValue || '00:00'}:00Z`)
  value.setUTCMinutes(value.getUTCMinutes() - minutes)
  return { id, date: value.toISOString().slice(0, 10), time: value.toISOString().slice(11, 16) }
}
const reminderMinutes = (event: Json) => {
  const start = new Date(`${string(event.date)}T${event.allDay ? '09:00' : string(event.startTime, '00:00')}:00Z`).getTime()
  return (Array.isArray(event.reminders) ? event.reminders : []).map(object).flatMap((reminder) => {
    const value = new Date(`${string(reminder.date)}T${string(reminder.time, '00:00')}:00Z`).getTime()
    const minutes = Math.round((start - value) / 60000)
    return Number.isFinite(minutes) && minutes >= 0 ? [minutes] : []
  }).sort((a, b) => a - b)
}

function normalizedEvent(provider: Provider, accountId: string, calendarId: string, value: unknown) {
  const raw = object(value)
  if (provider === 'google') {
    const start = object(raw.start); const end = object(raw.end); const allDay = Boolean(start.date)
    let startValue = string(start.dateTime, string(start.date)); let endValue = string(end.dateTime, string(end.date, startValue))
    let timeZone = string(start.timeZone, 'Europe/Madrid')
    if (!allDay && !string(start.timeZone) && /(?:Z|[+-]\d{2}:\d{2})$/i.test(startValue) && Number.isFinite(Date.parse(startValue)) && Number.isFinite(Date.parse(endValue))) {
      startValue = new Date(startValue).toISOString(); endValue = new Date(endValue).toISOString(); timeZone = 'UTC'
    }
    const exclusive = allDay && endValue ? new Date(`${endValue}T12:00:00Z`) : null
    if (exclusive) exclusive.setUTCDate(exclusive.getUTCDate() - 1)
    const recurrenceText = JSON.stringify(raw.recurrence ?? '').toUpperCase()
    const recurrence = recurrenceText.includes('FREQ=DAILY') ? 'daily' : recurrenceText.includes('FREQ=WEEKLY') ? 'weekly' : recurrenceText.includes('FREQ=MONTHLY') ? 'monthly' : recurrenceText.includes('FREQ=YEARLY') ? 'yearly' : 'none'
    const reminderConfig = object(raw.reminders)
    const reminders = Array.isArray(reminderConfig.overrides) ? reminderConfig.overrides.flatMap((value, index) => { const override = object(value); return typeof override.minutes === 'number' ? [reminderBefore(date(startValue), allDay ? '09:00' : time(startValue), override.minutes, `google-${string(raw.id)}-${index}`)] : [] }) : []
    return { provider, accountId, calendarId, externalId: string(raw.id), externalVersion: string(raw.etag, string(raw.updated)) || null, deleted: raw.status === 'cancelled', type: 'event', recurrence, completed: false, title: string(raw.summary, 'Sin título'), date: date(startValue), endDate: exclusive ? exclusive.toISOString().slice(0, 10) : date(endValue), startTime: allDay ? '00:00' : time(startValue), endTime: allDay ? '23:59' : time(endValue), allDay, timeZone, location: string(raw.location), notes: string(raw.description), color: 'blue', reminders, updatedAt: string(raw.updated, new Date().toISOString()) }
  }
  const start = object(raw.start); const end = object(raw.end); const location = object(raw.location)
  const startValue = string(start.dateTime); const endValue = string(end.dateTime, startValue); const allDay = Boolean(raw.isAllDay)
  const pattern = object(object(raw.recurrence).pattern)
  const recurrence = pattern.type === 'daily' ? 'daily' : pattern.type === 'weekly' ? 'weekly' : pattern.type === 'absoluteMonthly' || pattern.type === 'relativeMonthly' ? 'monthly' : pattern.type === 'absoluteYearly' || pattern.type === 'relativeYearly' ? 'yearly' : 'none'
  const reminders = raw.isReminderOn && typeof raw.reminderMinutesBeforeStart === 'number' ? [reminderBefore(date(startValue), allDay ? '09:00' : time(startValue), raw.reminderMinutesBeforeStart, `outlook-${string(raw.id)}`)] : []
  return { provider, accountId, calendarId, externalId: string(raw.id), externalVersion: string(raw.changeKey, string(raw['@odata.etag'])) || null, deleted: Boolean(raw.isCancelled) || Boolean(raw['@removed']), type: 'event', recurrence, completed: false, title: string(raw.subject, 'Sin título'), date: date(startValue), endDate: allDay && date(endValue) > date(startValue) ? offsetDate(date(endValue), -1) : date(endValue), startTime: allDay ? '00:00' : time(startValue), endTime: allDay ? '23:59' : time(endValue), allDay, timeZone: string(start.timeZone, 'Europe/Madrid'), location: string(location.displayName), notes: string(raw.bodyPreview), color: 'mint', reminders, updatedAt: string(raw.lastModifiedDateTime, new Date().toISOString()) }
}

const TABLET_EVENT_PROPERTY = 'String {5f0b6c1e-6d0f-4c59-9f0b-6a3c2f1d7e84} Name PabloTabletEventId'

/**
 * Crea en el calendario principal un evento nacido en la tablet. Si un envío anterior llegó al proveedor
 * pero se perdió la respuesta, el reintento actualiza ese mismo evento en vez de crear otro.
 */
async function publishOnce(provider: Provider, token: string, accountId: string, eventId: string, body: Json) {
  const key = await hash(`${accountId}:${eventId}`)
  if (provider === 'google') {
    const calendar = await (await providerFetch('https://www.googleapis.com/calendar/v3/calendars/primary', token)).json<Json>()
    const collection = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
    let raw: Json
    try {
      raw = await (await providerFetch(collection, token, { method: 'POST', body: JSON.stringify({ ...body, id: key }) })).json<Json>()
    } catch (error) {
      if (!(error instanceof ProviderError) || error.status !== 409) throw error
      raw = await (await providerFetch(`${collection}/${key}`, token)).json<Json>()
      // Si ya se borró en Google, no se resucita.
      if (raw.status !== 'cancelled') raw = await (await providerFetch(`${collection}/${key}`, token, { method: 'PATCH', body: JSON.stringify(body) })).json<Json>()
    }
    return normalizedEvent(provider, accountId, string(calendar.id), raw)
  }
  const calendar = await (await providerFetch('https://graph.microsoft.com/v1.0/me/calendar?$select=id', token)).json<Json>()
  const collection = 'https://graph.microsoft.com/v1.0/me/events'
  const findPublished = async () => {
    const filter = `singleValueExtendedProperties/Any(ep: ep/id eq '${TABLET_EVENT_PROPERTY}' and ep/value eq '${key}')`
    const payload = await (await providerFetch(`${collection}?$select=id&$filter=${encodeURIComponent(filter)}`, token)).json<Json>()
    return string(object((Array.isArray(payload.value) ? payload.value : [])[0]).id)
  }
  const update = async (id: string) => (await providerFetch(`${collection}/${encodeURIComponent(id)}`, token, { method: 'PATCH', body: JSON.stringify(body) })).json<Json>()
  const existing = await findPublished()
  if (existing) return normalizedEvent(provider, accountId, string(calendar.id), await update(existing))
  const { recurrence, ...rest } = body
  const payload = { ...rest, ...(recurrence ? { recurrence } : {}), transactionId: key, singleValueExtendedProperties: [{ id: TABLET_EVENT_PROPERTY, value: key }] }
  try {
    return normalizedEvent(provider, accountId, string(calendar.id), await (await providerFetch(collection, token, { method: 'POST', body: JSON.stringify(payload) })).json<Json>())
  } catch (error) {
    const published = error instanceof ProviderError && error.status === 409 ? await findPublished() : ''
    if (!published) throw error
    return normalizedEvent(provider, accountId, string(calendar.id), await update(published))
  }
}

export async function pushOutbox(provider: Provider, token: string, accountId: string, entries: Json[]) {
  const acknowledgedOutboxIds: string[] = []
  const createdEvents: Array<{ eventId: string; event: unknown }> = []
  const failedOutbox: Array<{ entryId: string; code: 'conflict' | 'reauthorize' | 'temporary' | 'error'; error: string }> = []
  for (const entry of entries) {
    const event = object(entry.event); const calendarId = string(event.calendarId); const externalId = string(event.externalId)
    const entryId = string(entry.id); const eventId = string(entry.eventId)
    const operation = string(entry.operation)
    const publishes = operation === 'create' && !calendarId
    if ((!calendarId && !publishes) || !entryId || !eventId) continue
    const collection = provider === 'google' ? `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events` : `https://graph.microsoft.com/v1.0/me/calendars/${encodeURIComponent(calendarId)}/events`
    const endpoint = externalId ? `${collection}/${encodeURIComponent(externalId)}` : collection
    const eventTimeZone = string(event.timeZone, 'Europe/Madrid')
    const reminders = reminderMinutes(event)
    const googleFrequency = { daily: 'DAILY', weekly: 'WEEKLY', monthly: 'MONTHLY', yearly: 'YEARLY' }[string(event.recurrence)]
    const outlookPattern = string(event.recurrence) === 'daily' ? { type: 'daily', interval: 1 } : string(event.recurrence) === 'weekly' ? { type: 'weekly', interval: 1, daysOfWeek: [outlookWeekday(event.date)] } : string(event.recurrence) === 'monthly' ? { type: 'absoluteMonthly', interval: 1, dayOfMonth: Number(string(event.date).slice(8, 10)) } : string(event.recurrence) === 'yearly' ? { type: 'absoluteYearly', interval: 1, dayOfMonth: Number(string(event.date).slice(8, 10)), month: Number(string(event.date).slice(5, 7)) } : null
    const body = provider === 'google'
      ? { summary: event.title, description: event.notes, location: event.location, start: event.allDay ? { date: event.date } : { dateTime: `${event.date}T${event.startTime}:00`, timeZone: eventTimeZone }, end: event.allDay ? { date: offsetDate(event.endDate) } : { dateTime: `${event.endDate}T${event.endTime}:00`, timeZone: eventTimeZone }, recurrence: googleFrequency ? [`RRULE:FREQ=${googleFrequency}`] : undefined, reminders: { useDefault: false, overrides: reminders.slice(0, 5).map((minutes) => ({ method: 'popup', minutes })) } }
      : { subject: event.title, body: { contentType: 'text', content: event.notes }, location: { displayName: event.location }, isAllDay: event.allDay, start: { dateTime: event.allDay ? `${event.date}T00:00:00` : `${event.date}T${event.startTime}:00`, timeZone: eventTimeZone }, end: { dateTime: event.allDay ? `${offsetDate(event.endDate)}T00:00:00` : `${event.endDate}T${event.endTime}:00`, timeZone: eventTimeZone }, recurrence: outlookPattern ? { pattern: outlookPattern, range: { type: 'noEnd', startDate: event.date, recurrenceTimeZone: eventTimeZone } } : null, isReminderOn: reminders.length > 0, reminderMinutesBeforeStart: reminders.at(-1) ?? 0 }
    try {
      if (publishes) {
        const created = await publishOnce(provider, token, accountId, eventId, body)
        acknowledgedOutboxIds.push(entryId)
        createdEvents.push({ eventId, event: { ...created, color: string(event.color, provider === 'google' ? 'blue' : 'mint') } })
        continue
      }
      if (operation === 'delete' && !externalId) { acknowledgedOutboxIds.push(entryId); continue }
      const response = await providerFetch(endpoint, token, { method: operation === 'create' ? 'POST' : operation === 'delete' ? 'DELETE' : 'PATCH', body: operation === 'delete' ? undefined : JSON.stringify(body), headers: entry.expectedVersion ? { 'If-Match': String(entry.expectedVersion) } : undefined })
      acknowledgedOutboxIds.push(entryId)
      if (operation === 'create') createdEvents.push({ eventId, event: { ...normalizedEvent(provider, string(event.accountId), calendarId, await response.json<Json>()), color: string(event.color, provider === 'google' ? 'blue' : 'mint') } })
    } catch (error) {
      const status = error instanceof ProviderError ? error.status : 0
      const code = status === 409 || status === 412 ? 'conflict' : status === 401 || status === 403 ? 'reauthorize' : status === 429 || status >= 500 ? 'temporary' : 'error'
      failedOutbox.push({ entryId, code, error: error instanceof Error ? error.message : 'No se pudo enviar el cambio al proveedor.' })
    }
  }
  return { acknowledgedOutboxIds, createdEvents, failedOutbox }
}

export async function pullGoogle(token: string, accountId: string, cursors: Json) {
  const calendarsPayload = await (await providerFetch('https://www.googleapis.com/calendar/v3/users/me/calendarList', token)).json<Json>()
  const calendarItems = Array.isArray(calendarsPayload.items) ? calendarsPayload.items.map(object) : []
  const calendars = calendarItems.map((item) => ({ id: `google:${encodeURIComponent(accountId)}:${encodeURIComponent(string(item.id))}`, accountId, provider: 'google', remoteId: string(item.id), name: string(item.summary, 'Calendario'), color: calendarColor('google', item.backgroundColor ?? item.colorId), visible: true, readOnly: !['writer', 'owner', 'writerWithoutPrivateAccess'].includes(string(item.accessRole)) }))
  const events: unknown[] = []; const nextCursors: Json = { ...cursors }
  for (const calendar of calendars) {
    const query = new URLSearchParams({ showDeleted: 'true', singleEvents: 'true', maxResults: '2500' })
    if (string(cursors[calendar.remoteId])) query.set('syncToken', string(cursors[calendar.remoteId])); else query.set('timeMin', new Date(Date.now() - 366 * 86400000).toISOString())
    let page = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendar.remoteId)}/events?${query}`
    let recoveredInvalidCursor = false
    while (page) {
      let payload: Json
      try {
        payload = await (await providerFetch(page, token)).json<Json>()
      } catch (error) {
        if (error instanceof ProviderError && error.status === 410 && !recoveredInvalidCursor) {
          recoveredInvalidCursor = true
          delete nextCursors[calendar.remoteId]
          const fullQuery = new URLSearchParams({ showDeleted: 'true', singleEvents: 'true', maxResults: '2500', timeMin: new Date(Date.now() - 366 * 86400000).toISOString() })
          page = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendar.remoteId)}/events?${fullQuery}`
          continue
        }
        throw error
      }
      for (const item of Array.isArray(payload.items) ? payload.items : []) events.push({ ...normalizedEvent('google', accountId, calendar.remoteId, item), color: calendar.color })
      page = typeof payload.nextPageToken === 'string' ? `${page.split('&pageToken=')[0]}&pageToken=${encodeURIComponent(payload.nextPageToken)}` : ''
      if (typeof payload.nextSyncToken === 'string') nextCursors[calendar.remoteId] = payload.nextSyncToken
    }
  }
  return { calendars, events, cursors: nextCursors }
}

const OUTLOOK_SERIES_FIELDS = ['subject', 'bodyPreview', 'location', 'isAllDay', 'isReminderOn', 'reminderMinutesBeforeStart', 'lastModifiedDateTime']
const OUTLOOK_BATCH_SIZE = 20

async function fetchOutlookSeries(token: string, calendarId: string, ids: string[]) {
  const found = new Map<string, Json>()
  for (let index = 0; index < ids.length; index += OUTLOOK_BATCH_SIZE) {
    const requests = ids.slice(index, index + OUTLOOK_BATCH_SIZE).map((id) => ({ id, method: 'GET', url: `/me/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(id)}?$select=${OUTLOOK_SERIES_FIELDS.join(',')}` }))
    const payload = await (await providerFetch('https://graph.microsoft.com/v1.0/$batch', token, { method: 'POST', body: JSON.stringify({ requests }) })).json<Json>()
    for (const response of (Array.isArray(payload.responses) ? payload.responses : []).map(object)) {
      const status = Number(response.status)
      if (status === 200) found.set(string(response.id), object(response.body))
      // Una serie borrada no debe impedir la sincronización; otro fallo sí, para no avanzar el cursor con datos incompletos.
      else if (status !== 404 && status !== 410) throw new ProviderError(status, `El proveedor de calendario respondió ${status}.`)
    }
  }
  return found
}

/** Graph entrega la serie aparte y sus repeticiones solo con las fechas: cada repetición toma de la serie los datos que le faltan. */
async function resolveOutlookSeries(token: string, calendarId: string, items: Json[]) {
  const series = new Map(items.filter((item) => item.type === 'seriesMaster').map((item) => [string(item.id), item]))
  const missing = new Set(items.map((item) => string(item.seriesMasterId)).filter((id) => id && !series.has(id)))
  for (const [id, item] of await fetchOutlookSeries(token, calendarId, [...missing])) series.set(id, item)
  return items.map((item) => {
    // La serie no es una cita: se marca como borrada para retirarla también de las tablets que ya la guardaron.
    if (item.type === 'seriesMaster') return { ...item, '@removed': { reason: 'changed' } }
    const master = series.get(string(item.seriesMasterId))
    if (!master) return item
    const inherited = OUTLOOK_SERIES_FIELDS.filter((field) => item[field] === undefined || item[field] === null).map((field) => [field, master[field]])
    return { ...item, ...Object.fromEntries(inherited) }
  })
}

export async function pullOutlook(token: string, accountId: string, cursors: Json) {
  const calendarPayload = await (await providerFetch('https://graph.microsoft.com/v1.0/me/calendars?$select=id,name,canEdit,color', token)).json<Json>()
  const calendarItems = Array.isArray(calendarPayload.value) ? calendarPayload.value.map(object) : []
  const calendars = calendarItems.map((item) => ({ id: `outlook:${encodeURIComponent(accountId)}:${encodeURIComponent(string(item.id))}`, accountId, provider: 'outlook', remoteId: string(item.id), name: string(item.name, 'Calendario'), color: calendarColor('outlook', item.color), visible: true, readOnly: item.canEdit === false }))
  const events: unknown[] = []; const nextCursors: Json = { ...cursors }
  for (const calendar of calendars) {
    const start = new Date(Date.now() - 366 * 86400000).toISOString(); const end = new Date(Date.now() + 732 * 86400000).toISOString()
    const fullPage = `https://graph.microsoft.com/v1.0/me/calendars/${encodeURIComponent(calendar.remoteId)}/calendarView/delta?startDateTime=${encodeURIComponent(start)}&endDateTime=${encodeURIComponent(end)}`
    let page = string(cursors[calendar.remoteId], fullPage)
    let recoveredInvalidCursor = false
    let items: Json[] = []
    while (page) {
      let payload: Json
      try {
        payload = await (await providerFetch(page, token, { headers: { Prefer: 'odata.maxpagesize=200' } })).json<Json>()
      } catch (error) {
        if (error instanceof ProviderError && error.status === 410 && !recoveredInvalidCursor) {
          recoveredInvalidCursor = true
          delete nextCursors[calendar.remoteId]
          page = fullPage
          items = []
          continue
        }
        throw error
      }
      items.push(...(Array.isArray(payload.value) ? payload.value.map(object) : []))
      page = string(payload['@odata.nextLink'])
      if (typeof payload['@odata.deltaLink'] === 'string') nextCursors[calendar.remoteId] = payload['@odata.deltaLink']
    }
    for (const item of await resolveOutlookSeries(token, calendar.remoteId, items)) events.push({ ...normalizedEvent('outlook', accountId, calendar.remoteId, item), color: calendar.color })
  }
  return { calendars, events, cursors: nextCursors }
}

async function handle(request: Request, env: Env) {
  const url = new URL(request.url)
  if (request.method === 'GET' && publicPages[url.pathname]) return publicPages[url.pathname]()
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders })
  if (request.method === 'POST' && url.pathname === '/v1/calendar/pairings') {
    const body = await request.json<Json>(); const provider = body.provider
    if (provider !== 'google' && provider !== 'outlook') return json({ error: 'Proveedor no válido.' }, 400)
    const id = crypto.randomUUID(); const pollToken = random(); const state = random(); const codeVerifier = random(); const codeChallenge = b64url(await crypto.subtle.digest('SHA-256', bytes(codeVerifier))); const expiresAt = Date.now() + 10 * 60_000
    await env.DB.prepare('INSERT INTO pairings (id, provider, poll_hash, state, code_verifier, expires_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, provider, await hash(pollToken), state, codeVerifier, expiresAt).run()
    return json({ id, provider, authorizationUrl: authorizationUrl(env, provider, state, codeChallenge), pollToken, expiresAt: new Date(expiresAt).toISOString() }, 201)
  }
  const callback = /^\/oauth\/(google|outlook)\/callback$/.exec(url.pathname)
  if (request.method === 'GET' && callback) {
    const provider = callback[1] as Provider; const state = url.searchParams.get('state'); const code = url.searchParams.get('code')
    if (!state || !code) return new Response('Autorización incompleta.', { status: 400 })
    const pairing = await env.DB.prepare('SELECT * FROM pairings WHERE state = ? AND provider = ?').bind(state, provider).first<Json>()
    if (!pairing || pairing.status !== 'pending' || Number(pairing.expires_at) < Date.now()) return new Response('La vinculación ha caducado o ya se ha utilizado.', { status: 400 })
    const tokens = await exchangeCode(env, provider, code, String(pairing.code_verifier)); const profile = await providerProfile(provider, tokens.access_token); const connectionId = crypto.randomUUID(); const connectionToken = random()
    await env.DB.prepare('INSERT INTO connections (id, provider, email, display_name, connection_hash, encrypted_tokens, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(connectionId, provider, profile.email, profile.displayName, await hash(connectionToken), await encrypt(env, tokens), Date.now()).run()
    const result = { account: { id: connectionId, provider, email: profile.email, displayName: profile.displayName, status: 'connected', enabled: true, lastSyncedAt: null, error: null }, connectionToken }
    await env.DB.prepare("UPDATE pairings SET status = 'connected', result_json = ? WHERE id = ?").bind(await encrypt(env, result), pairing.id).run()
    return new Response(connectionSuccessPage(provider), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })
  }
  const pairingMatch = /^\/v1\/calendar\/pairings\/([^/]+)$/.exec(url.pathname)
  if (request.method === 'GET' && pairingMatch) {
    const row = await env.DB.prepare('SELECT * FROM pairings WHERE id = ?').bind(pairingMatch[1]).first<Json>(); const token = request.headers.get('Authorization')?.replace('Bearer ', '') ?? ''
    if (!row || await hash(token) !== row.poll_hash) return json({ error: 'Vinculación no válida.' }, 401)
    if (Number(row.expires_at) < Date.now()) return json({ state: 'expired' })
    if (row.status !== 'connected' || typeof row.result_json !== 'string') return json({ state: 'pending' })
    return json({ state: 'connected', ...await decrypt<Json>(env, row.result_json) })
  }
  const connectionMatch = /^\/v1\/calendar\/connections\/([^/]+)(\/sync)?$/.exec(url.pathname)
  if (connectionMatch) {
    const row = await env.DB.prepare('SELECT * FROM connections WHERE id = ?').bind(connectionMatch[1]).first<Json>(); const token = request.headers.get('Authorization')?.replace('Bearer ', '') ?? ''
    if (!row || await hash(token) !== row.connection_hash) return json({ error: 'Conexión no válida.' }, 401)
    if (request.method === 'DELETE' && !connectionMatch[2]) { await env.DB.prepare('DELETE FROM connections WHERE id = ?').bind(row.id).run(); return json({ ok: true }) }
    if (request.method === 'POST' && connectionMatch[2]) {
      const provider = row.provider as Provider; let tokens = await decrypt<Tokens>(env, String(row.encrypted_tokens)); tokens = await refreshTokens(env, provider, tokens)
      const body = await request.json<Json>(); const entries = Array.isArray(body.outbox) ? body.outbox.map(object) : []; const outboxResult = await pushOutbox(provider, tokens.access_token, String(row.id), entries)
      const cursors = typeof row.sync_cursor === 'string' ? JSON.parse(row.sync_cursor) as Json : {}; const pulled = provider === 'google' ? await pullGoogle(tokens.access_token, String(row.id), cursors) : await pullOutlook(tokens.access_token, String(row.id), cursors)
      const syncedAt = new Date().toISOString(); await env.DB.prepare('UPDATE connections SET encrypted_tokens = ?, sync_cursor = ?, updated_at = ? WHERE id = ?').bind(await encrypt(env, tokens), JSON.stringify(pulled.cursors), Date.now(), row.id).run()
      return json({ calendars: pulled.calendars, events: pulled.events, ...outboxResult, syncedAt })
    }
  }
  return json({ error: 'Ruta no encontrada.' }, 404)
}

export default { async fetch(request: Request, env: Env) { try { return await handle(request, env) } catch (error) { console.error(error); return json({ error: error instanceof Error ? error.message : 'Error interno.' }, 500) } } }
