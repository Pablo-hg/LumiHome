import { describe, expect, it } from 'vitest'
import { AssistantTimeRequired, validateAssistantCommand } from '../assistant/contracts'
import { executeAssistantCommand } from '../assistant/executor'
import { LocalAssistantProvider } from '../assistant/localProvider'
import { prepareAssistantCommand } from '../assistant/prepare'
import { isSpokenCancellation, isSpokenConfirmation } from '../assistant/spokenText'
import { getUpcomingCalendarEvents } from '../calendarUpcoming'
import { loadDashboardState } from '../dashboardState'

const provider = new LocalAssistantProvider()
// Lunes, 28 de diciembre de 2026.
const now = new Date('2026-12-28T10:00:00+01:00')
const ask = async (text: string, timeClarification?: { title: string; date: string; timeZone: string }) => {
  const { command } = await provider.interpret({ text, locale: 'es-ES', now: now.toISOString(), timeZone: 'Europe/Madrid', timeClarification })
  return validateAssistantCommand(command)
}
const args = async (text: string) => (await ask(text)).args as Record<string, unknown>
const everyDay = [1, 2, 3, 4, 5, 6, 7]
const state = (value: object) => loadDashboardState(JSON.stringify(value))
const task = (id: string, date: string, extra: object = {}) => ({ id, type: 'task', title: id, date, endDate: date, startTime: '00:00', endTime: '23:59', allDay: true, recurrence: 'none', completed: false, source: 'local', ...extra })
const run = (command: Parameters<typeof executeAssistantCommand>[1], value: object, extra: object = {}) => executeAssistantCommand(state(value), command, { now, homeWeatherLocation: null, homeWeatherForecast: null, createId: () => 'id', language: 'es', ...extra })

describe('alarmas habladas', () => {
  it.each([
    ['Pon una alarma a las 7', '07:00', everyDay],
    ['Pon una alarma a las 7:30', '07:30', everyDay],
    ['Pon una alarma a las 7 de la tarde', '19:00', everyDay],
    ['Pon una alarma a las 7 y media', '07:30', everyDay],
    ['Pon una alarma a las siete y media de la mañana', '07:30', everyDay],
    ['Pon una alarma a las 8 y cuarto de la mañana.', '08:15', everyDay],
    ['Pon una alarma a las 8 menos cuarto', '07:45', everyDay],
    ['Pon una alarma a las 9:15 de la noche', '21:15', everyDay],
    ['Alarma todos los días a las 6:45', '06:45', everyDay],
    ['Pon la alarma a las 7 de lunes a viernes', '07:00', [2, 3, 4, 5, 6]],
    ['Pon una alarma los sábados y domingos a las 10', '10:00', [1, 7]],
  ])('%s', async (text, time, repeatDays) => {
    const command = await ask(text)
    expect(command.type).toBe('create_alarm')
    expect(command.args).toMatchObject({ repeatDays })
    expect((command.args as { at: string }).at.slice(11, 16)).toBe(time)
  })

  it.each(['Apaga la alarma a las 7', 'Quita la alarma de las 7', 'Pon una alarma a las 7 para mi hermana', 'Pon una alarma mañana a las 7', 'Pon una alarma a las 27'])('no crea nada con «%s»', async (text) => {
    await expect(ask(text)).rejects.toThrow()
  })

  it('lee los días reales de la alarma', () => {
    const alarm = { id: 'a', label: 'Trabajo', time: '07:00', enabled: true, weekdays: [2, 3, 4, 5, 6] }
    expect(run({ type: 'get_clock_status', args: { include: 'alarms' } }, { alarms: [alarm] }).response).toContain('lunes, martes, miércoles, jueves y viernes')
  })
})

describe('fechas alrededor de fin de año', () => {
  it.each(['¿Qué tengo el 6 de enero?', '¿Qué tengo el 6/1?'])('%s busca el próximo enero', async (text) => {
    expect(await args(text)).toMatchObject({ from: '2027-01-06T00:00:00', to: '2027-01-06T23:59:59' })
  })
  it('respeta el año indicado y las fechas que aún no han pasado', async () => {
    expect(await args('¿Qué tengo el 6 de enero de 2026?')).toMatchObject({ from: '2026-01-06T00:00:00' })
    expect(await args('¿Qué tengo el 31 de diciembre?')).toMatchObject({ from: '2026-12-31T00:00:00' })
  })
  it('consulta los cumpleaños de un mes', async () => {
    expect(await args('¿Qué cumpleaños hay en enero?')).toMatchObject({ type: 'birthday', from: '2027-01-01T00:00:00', to: '2027-01-31T23:59:59' })
    expect(await ask('¿Cuándo es el cumpleaños de Ana?')).toEqual({ type: 'find_calendar', args: { query: 'cumpleanos de ana' } })
  })
})

describe('preguntas habituales', () => {
  it.each([
    ['¿Qué tengo para mañana?', '2026-12-29'], ['¿Qué tengo que hacer mañana?', '2026-12-29'], ['¿Qué tengo este viernes?', '2027-01-01'],
  ])('%s', async (text, date) => expect(await args(text)).toMatchObject({ from: `${date}T00:00:00`, to: `${date}T23:59:59` }))
  it.each(['¿Qué tengo para hoy?', '¿Qué tengo que hacer hoy?', '¿Qué tengo esta tarde?'])('%s resume el día', async (text) => {
    expect(await ask(text)).toEqual({ type: 'get_daily_summary', args: { date: '2026-12-28' } })
  })
  it('¿Qué notas tengo?', async () => expect((await ask('¿Qué notas tengo?')).type).toBe('get_notes'))

  it('incluye tareas atrasadas y futuras, y una sola vez las repetidas', async () => {
    const command = await ask('¿Qué tareas tengo pendientes?')
    const { response } = run(command, { calendarEvents: [task('Atrasada', '2026-12-26'), task('Futura', '2027-01-02'), task('Diaria', '2026-12-01', { recurrence: 'daily' }), task('Hecha', '2026-12-28', { completed: true })] })
    expect(response).toContain('Atrasada')
    expect(response).toContain('Futura')
    expect(response.match(/Diaria/g)).toHaveLength(1)
    expect(response).not.toContain('Hecha')
  })

  it.each([['¿Qué tiempo hará esta mañana?', 'today'], ['¿Qué tiempo hará mañana?', 'tomorrow'], ['¿Qué tiempo hará mañana por la mañana?', 'tomorrow'], ['¿Qué tiempo hace?', 'today']])('%s', async (text, period) => {
    expect(await args(text)).toEqual({ period })
  })
  it.each(['¿Qué tiempo hará el viernes?', '¿Qué tiempo hizo ayer?', '¿Qué tiempo hará el 6 de enero?'])('no responde con otro día a «%s»', async (text) => {
    await expect(ask(text)).rejects.toThrow('Por ahora puedo consultar')
  })
  it('usa la previsión de la fecha aunque se descargara ayer', () => {
    const day = (date: string, max: number) => ({ date, weatherCode: 0, temperatureMax: max, temperatureMin: 1 })
    const homeWeatherForecast = { current: { temperature: 5, weatherCode: 0 }, daily: [day('2026-12-27', 11), day('2026-12-28', 22), day('2026-12-29', 33)] }
    const { response } = run({ type: 'get_weather', args: { period: 'today' } }, {}, { homeWeatherLocation: { id: 'x', name: 'Casa', timezone: 'Europe/Madrid' }, homeWeatherForecast })
    expect(response).toContain('22°')
  })
})

describe('temporizadores hablados', () => {
  it.each([['media hora', 1800], ['una hora y media', 5400], ['cincuenta minutos', 3000], ['10 min', 600], ['un cuarto de hora', 900], ['2 horas', 7200], ['1 hora y 15 minutos', 4500]])('Temporizador de %s', async (text, durationSeconds) => {
    expect(await args(`Pon un temporizador de ${text}`)).toMatchObject({ durationSeconds })
  })
})

describe('tareas y avisos con hora', () => {
  it.each(['Crea una tarea para hoy a las 6 de la tarde: sacar al perro', 'Crea una tarea para hoy a las 6 de la tarde sacar al perro', 'Crea una tarea para hoy: sacar al perro a las 6 de la tarde'])('%s', async (text) => {
    expect(await ask(text)).toMatchObject({ type: 'create_task_reminder', args: { title: 'sacar al perro', date: '2026-12-28', time: '18:00' } })
  })
  it('no confunde un título normal con una hora', async () => {
    expect(await ask('Crea una tarea para mañana: ir a la tienda')).toMatchObject({ type: 'create_task', args: { title: 'ir a la tienda' } })
  })
  it.each([['las 5 de la tarde', '17:00'], ['a las 17 horas', '17:00'], ['a las 5 menos cuarto de la tarde', '16:45'], ['a la una menos cuarto de la tarde', '12:45'], ['a las 17:30', '17:30']])('acepta «%s» como hora', async (text, time) => {
    expect((await ask(text, { title: 'Pan', date: '2026-12-29', timeZone: 'Europe/Madrid' })).args).toMatchObject({ time })
  })
  it('sigue preguntando si la hora es ambigua', async () => {
    await expect(ask('a las 5', { title: 'Pan', date: '2026-12-29', timeZone: 'Europe/Madrid' })).rejects.toBeInstanceOf(AssistantTimeRequired)
  })
  it('acorta la antelación cuando el aviso habitual ya habría pasado', () => {
    const command = { type: 'create_task_reminder' as const, args: { title: 'Llamar', date: '2026-12-28', time: '10:45', timeZone: 'Europe/Madrid', reminderMinutesBefore: 60 } }
    expect(prepareAssistantCommand(state({}), command, new Date('2026-12-28T10:00:00')).args).toMatchObject({ reminderMinutesBefore: 30 })
    expect(prepareAssistantCommand(state({}), command, new Date('2026-12-28T09:00:00')).args).toMatchObject({ reminderMinutesBefore: 60 })
    expect(() => prepareAssistantCommand(state({}), command, new Date('2026-12-28T10:45:00'))).toThrow('ya ha pasado')
  })
  it('explica un evento que terminaría antes de empezar', async () => {
    await expect(ask('Crea un evento para mañana de 23:00 a 01:00: Cena')).rejects.toThrow('posterior al inicio')
    expect(await args('Crea un evento para mañana de 11 a 1 de la tarde: Médico')).toMatchObject({ startTime: '11:00', endTime: '13:00' })
  })
})

describe('respuestas a una propuesta', () => {
  it.each(['Sí', 'Vale.', 'ok', 'Perfecto', 'Claro que sí', 'Sí, me parece bien', 'sí por favor', 'Correcto', 'Confirmar'])('«%s» confirma', (text) => {
    expect([isSpokenConfirmation(text), isSpokenCancellation(text)]).toEqual([true, false])
  })
  it.each(['No', 'Cancelar.', 'cancélalo', 'Déjalo', 'mejor no', 'olvídalo', 'No, gracias'])('«%s» cancela', (text) => {
    expect([isSpokenConfirmation(text), isSpokenCancellation(text)]).toEqual([false, true])
  })
  it.each(['sí pero a las seis', 'no sé', 'gracias', 'vale no', 'por favor'])('«%s» no decide nada', (text) => {
    expect([isSpokenConfirmation(text), isSpokenCancellation(text)]).toEqual([false, false])
  })
})

describe('tareas atrasadas en la lista de próximos', () => {
  it('las mantiene una semana, detrás de lo que está por venir', () => {
    const { calendarEvents } = state({ calendarEvents: [task('Ayer', '2026-12-27'), task('Vieja', '2026-11-01'), task('Mañana', '2026-12-29'), task('Ayer hecha', '2026-12-27', { completed: true })] })
    const titles = getUpcomingCalendarEvents(calendarEvents, new Date('2026-12-28T10:00:00'), '10:00', 50).filter((event) => event.source === 'local').map((event) => event.title)
    expect(titles).toEqual(['Mañana', 'Ayer'])
  })
})
