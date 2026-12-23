import { describe, expect, it } from 'vitest'
import { AssistantTimeRequired, validateAssistantCommand, type AssistantTimeContext } from '../assistant/contracts'
import { executeAssistantCommand } from '../assistant/executor'
import { LocalAssistantProvider } from '../assistant/localProvider'
import { loadDashboardState } from '../dashboardState'

const provider = new LocalAssistantProvider()
// Lunes, 28 de diciembre de 2026, a las diez de la mañana.
const now = new Date('2026-12-28T10:00:00+01:00')
const ask = async (text: string, timeClarification?: AssistantTimeContext, at = now) => validateAssistantCommand((await provider.interpret({ text, locale: 'es-ES', now: at.toISOString(), timeZone: 'Europe/Madrid', timeClarification })).command)
const pending = async (text: string) => {
  const error = await ask(text).catch((reason: unknown) => reason)
  expect(error).toBeInstanceOf(AssistantTimeRequired)
  return (error as AssistantTimeRequired).context
}

describe('avisos dichos con naturalidad', () => {
  it.each([
    ['Recuérdame llamar a mamá mañana a las seis de la tarde', 'llamar a mamá', '2026-12-29', '18:00'],
    ['Recuérdame mañana llamar al dentista a las 10 de la mañana', 'llamar al dentista', '2026-12-29', '10:00'],
    ['Oye Lumi, recuérdame el jueves a las 5 de la tarde recoger el paquete', 'recoger el paquete', '2026-12-31', '17:00'],
    ['¿Me recuerdas mañana a las ocho de la tarde que saque la basura?', 'saque la basura', '2026-12-29', '20:00'],
    ['Recuérdame tomar la pastilla esta noche a las 10', 'tomar la pastilla', '2026-12-28', '22:00'],
    ['Recuérdame el 6 de enero a las 11 de la mañana comprar el roscón', 'comprar el roscón', '2027-01-06', '11:00'],
    ['Avísame mañana a las 9 de la mañana de ir al médico, por favor', 'ir al médico', '2026-12-29', '09:00'],
    ['Pon un recordatorio para mañana a las 9 de la mañana: médico', 'médico', '2026-12-29', '09:00'],
    ['Recuérdame sacar la basura a las 10 de la noche', 'sacar la basura', '2026-12-28', '22:00'],
  ])('%s', async (text, title, date, time) => {
    expect(await ask(text)).toMatchObject({ type: 'create_task_reminder', args: { title, date, time } })
  })

  it('sin decir el día, una hora ya pasada es mañana', async () => {
    expect(await ask('Recuérdame sacar la basura a las 9 de la mañana')).toMatchObject({ args: { date: '2026-12-29', time: '09:00' } })
    // A las diez de la mañana, «a las 6» de hoy solo puede ser por la tarde.
    expect(await ask('Recuérdame a las 6 que llame a Juan')).toMatchObject({ args: { date: '2026-12-28', time: '18:00' } })
  })

  it('pregunta la hora y usa la respuesta', async () => {
    const context = await pending('Recuérdame comprar pan')
    expect(await ask('a las 9 de la mañana', context)).toMatchObject({ type: 'create_task_reminder', args: { title: 'comprar pan', date: '2026-12-29', time: '09:00' } })
    expect(await pending('Recuérdame felicitar a Ana mañana')).toMatchObject({ title: 'felicitar a Ana', date: '2026-12-29' })
  })

  it('usa un temporizador con nombre para plazos cortos', async () => {
    expect(await ask('Recuérdame en 10 minutos que apague el horno')).toEqual({ type: 'start_timer', args: { label: 'apague el horno', durationSeconds: 600 } })
    expect(await ask('Avísame dentro de una hora y media para sacar la lavadora')).toEqual({ type: 'start_timer', args: { label: 'sacar la lavadora', durationSeconds: 5400 } })
    expect(await ask('Avísame en diez minutos')).toMatchObject({ type: 'start_timer', args: { durationSeconds: 600 } })
    expect(await ask('Cuenta atrás de 5 minutos')).toMatchObject({ type: 'start_timer', args: { durationSeconds: 300 } })
  })
})

describe('citas y tareas', () => {
  it.each([
    ['Apunta dentista el viernes a las cinco de la tarde', 'dentista', '2027-01-01', '17:00', '18:00'],
    ['El viernes tengo dentista a las 5 de la tarde', 'dentista', '2027-01-01', '17:00', '18:00'],
    ['Mañana a las 10 de la mañana tengo médico', 'médico', '2026-12-29', '10:00', '11:00'],
    ['Agenda comida con Marta el domingo a las dos de la tarde', 'comida con Marta', '2027-01-03', '14:00', '15:00'],
    ['Añade al calendario reunión de vecinos el miércoles de 7 a 8 de la tarde', 'reunión de vecinos', '2026-12-30', '19:00', '20:00'],
    ['Apunta una cita con el médico el martes a las 11 de la mañana', 'cita con el médico', '2026-12-29', '11:00', '12:00'],
    ['Apunta dentista el jueves de la semana que viene a las 5 de la tarde', 'dentista', '2027-01-07', '17:00', '18:00'],
    ['Apunta cena mañana a las 11 de la noche', 'cena', '2026-12-29', '23:00', '23:59'],
  ])('%s', async (text, title, date, startTime, endTime) => {
    expect(await ask(text)).toMatchObject({ type: 'create_event', args: { title, date, startTime, endTime } })
  })

  it('al aclarar la hora de una cita sigue siendo una cita', async () => {
    const context = await pending('Crea una cita para mañana a las 5 con el fisio')
    expect(await ask('de la tarde', context)).toMatchObject({ type: 'create_event', args: { startTime: '17:00', endTime: '18:00' } })
  })

  it.each([
    ['Añade una tarea: limpiar la cocina', 'limpiar la cocina', '2026-12-28'],
    ['Crea una tarea para el viernes: comprar pilas', 'comprar pilas', '2027-01-01'],
    ['Tengo que comprar pilas mañana', 'comprar pilas', '2026-12-29'],
    ['Mañana tengo que ir al banco', 'ir al banco', '2026-12-29'],
  ])('%s', async (text, title, date) => {
    expect(await ask(text)).toMatchObject({ type: 'create_task', args: { title, date } })
  })

  it('completa tareas dichas de otra forma', async () => {
    for (const text of ['Marca comprar pilas como hecha', 'Ya he hecho la tarea comprar pilas']) expect(await ask(text)).toMatchObject({ type: 'request_task_change', args: { title: 'comprar pilas', action: 'complete' } })
  })

  it('guarda como nota lo que no tiene día ni hora', async () => {
    expect(await ask('Apunta comprar leche')).toMatchObject({ type: 'create_note', args: { content: 'comprar leche' } })
    expect(await ask('Toma nota de que el fontanero viene el jueves')).toMatchObject({ type: 'create_note', args: { content: 'el fontanero viene el jueves' } })
  })

  it.each(['Tengo hambre', 'Pon música', 'Cuéntame un chiste', 'Despiértame mañana a las 7', 'Recuérdame el 30 de febrero a las 9 de la mañana pagar', 'El viernes a las 9 de la mañana y el sábado a las 10 de la mañana tengo examen', 'Crea un evento mañana de 5 a 6: fútbol'])('no se inventa nada con «%s»', async (text) => {
    await expect(ask(text)).rejects.toThrow()
  })
})

describe('preguntas cotidianas', () => {
  it.each([['¿Qué hay mañana?', '2026-12-29', '2026-12-29'], ['¿Tengo algo el viernes?', '2027-01-01', '2027-01-01'], ['¿Qué tengo el fin de semana?', '2027-01-02', '2027-01-03'], ['¿Tenemos algo este finde?', '2027-01-02', '2027-01-03'], ['¿Qué tengo el fin de semana que viene?', '2027-01-09', '2027-01-10']])('%s', async (text, from, to) => {
    expect(await ask(text)).toMatchObject({ type: 'get_calendar', args: { from: `${from}T00:00:00`, to: `${to}T23:59:59` } })
  })
  it('en domingo, el fin de semana es ese mismo día', async () => {
    expect(await ask('¿Qué tengo el fin de semana?', undefined, new Date('2027-01-03T10:00:00+01:00'))).toMatchObject({ args: { from: '2027-01-03T00:00:00', to: '2027-01-03T23:59:59' } })
  })
  it.each([['Buenos días', 'get_daily_summary'], ['¿Qué planes tengo hoy?', 'get_daily_summary'], ['¿Cuánto queda?', 'get_clock_status'], ['Despiértame a las 7', 'create_alarm'], ['¿Qué puedes hacer?', 'get_local_help'], ['Gracias', 'get_local_help'], ['¿Qué tengo pendiente?', 'get_calendar']])('%s', async (text, type) => {
    expect((await ask(text)).type).toBe(type)
  })
  it.each([['¿Necesito paraguas mañana?', 'tomorrow'], ['¿Hace frío fuera?', 'now'], ['¿Va a llover hoy?', 'today']])('%s', async (text, period) => {
    expect(await ask(text)).toEqual({ type: 'get_weather', args: { period } })
  })

  it('busca cuándo es algo y la próxima cita', async () => {
    const event = (title: string, date: string, extra: object = {}) => ({ id: title + date, type: 'event', title, date, endDate: date, startTime: '17:00', endTime: '18:00', allDay: false, recurrence: 'none', completed: false, source: 'local', ...extra })
    const state = loadDashboardState(JSON.stringify({ calendarEvents: [event('Dentista', '2026-12-20'), event('Dentista', '2027-01-08'), event('Reunión', '2026-12-28', { startTime: '08:00', endTime: '09:00' }), event('Cine', '2026-12-30'), event('Cumpleaños de Ana', '1990-02-03', { type: 'birthday', recurrence: 'yearly', allDay: true })] }))
    const answer = async (text: string) => executeAssistantCommand(state, await ask(text), { now: new Date('2026-12-28T10:00:00'), homeWeatherLocation: null, homeWeatherForecast: null, createId: () => 'id', language: 'es' }).response
    expect(await answer('¿Cuándo tengo dentista?')).toContain('8 de enero')
    expect(await answer('¿A qué hora tengo el dentista?')).toContain('17:00')
    expect(await answer('¿Cuándo es el cumpleaños de Ana?')).toContain('3 de febrero')
    expect(await answer('¿Cuándo es mi próxima cita?')).toContain('Cine')
    expect(await answer('¿Cuándo tengo notario?')).toContain('No he encontrado')
  })
})
