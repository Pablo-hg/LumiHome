import { describe, expect, it } from 'vitest'
import { requiresAssistantConfirmation, validateAssistantCommand } from '../assistant/contracts'
import { assistantCommandSummary, executeAssistantCommand } from '../assistant/executor'
import { LocalAssistantProvider } from '../assistant/localProvider'
import { prepareAssistantCommand } from '../assistant/prepare'
import { loadDashboardState, type DashboardState } from '../dashboardState'

const provider = new LocalAssistantProvider()
// Lunes, 28 de diciembre de 2026.
const now = new Date('2026-12-28T10:00:00')
const event = (title: string, date: string, extra: object = {}) => ({ id: `${title}-${date}`, type: 'event', title, date, endDate: date, startTime: '17:00', endTime: '18:30', allDay: false, recurrence: 'none', completed: false, source: 'local', reminders: [], ...extra })
const state = (value: object) => loadDashboardState(JSON.stringify(value))
let nextId = 0
const prepare = async (current: DashboardState, text: string) => {
  const { command } = await provider.interpret({ text, locale: 'es-ES', now: now.toISOString(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })
  const requested = validateAssistantCommand(command)
  expect(requiresAssistantConfirmation(requested)).toBe(true)
  return validateAssistantCommand(prepareAssistantCommand(current, requested, now))
}
const run = (current: DashboardState, command: Parameters<typeof executeAssistantCommand>[1]) => executeAssistantCommand(current, command, { now, homeWeatherLocation: null, homeWeatherForecast: null, createId: () => `nuevo-${++nextId}`, language: 'es' })
/** Pide, confirma y devuelve el resultado. */
const say = async (current: DashboardState, text: string) => {
  const command = await prepare(current, text)
  expect(requiresAssistantConfirmation(command)).toBe(true)
  return run(current, command)
}

describe('borrar de la agenda', () => {
  const agenda = state({ calendarEvents: [event('Dentista', '2026-12-30'), event('Reunión de vecinos', '2026-12-29'), event('Comprar pilas', '2026-12-29', { type: 'task', allDay: true })] })

  it.each([['Borra el dentista', 'Dentista'], ['Cancela la cita del dentista', 'Dentista'], ['Elimina el evento reunión de vecinos', 'Reunión de vecinos'], ['Anula la reunión de vecinos de mañana', 'Reunión de vecinos'], ['Borra la tarea de comprar pilas', 'Comprar pilas'], ['Quita el recordatorio de comprar pilas', 'Comprar pilas']])('%s', async (text, title) => {
    const result = await say(agenda, text)
    expect(agenda.calendarEvents.filter((item) => !result.state.calendarEvents.some((left) => left.id === item.id)).map((item) => item.title)).toEqual([title])
  })

  it('no borra nada si duda, no lo encuentra o es de otro calendario', async () => {
    const two = state({ calendarEvents: [event('Dentista Ana', '2026-12-30'), event('Dentista Luis', '2027-01-02')] })
    await expect(prepare(two, 'Borra el dentista')).rejects.toThrow('Dentista Ana')
    expect(await prepare(two, 'Borra el dentista del sábado')).toMatchObject({ args: { title: 'Dentista Luis' } })
    await expect(prepare(agenda, 'Borra el notario')).rejects.toThrow('No he encontrado')
    await expect(prepare(agenda, 'Borra lo de mañana')).rejects.toThrow('una cosa cada vez')
    await expect(prepare(agenda, 'Borra todo')).rejects.toThrow('una cosa cada vez')
    await expect(prepare(agenda, 'Borra todas las citas')).rejects.toThrow('una cosa cada vez')
    const remote = structuredClone(agenda)
    Object.assign(remote.calendarEvents.find((item) => item.title === 'Dentista')!, { source: 'google', accountId: 'a', syncStatus: 'synced' })
    await expect(prepare(remote, 'Borra el dentista')).rejects.toThrow('otro calendario')
    const sending = structuredClone(agenda)
    sending.calendarEvents.find((item) => item.title === 'Dentista')!.sendTo = ['google']
    await expect(prepare(sending, 'Borra el dentista')).rejects.toThrow('enviando')
  })

  it('avisa de que se borra toda la serie', async () => {
    const birthday = state({ calendarEvents: [event('Cumpleaños de Ana', '1990-02-03', { type: 'birthday', recurrence: 'yearly', allDay: true })] })
    const command = await prepare(birthday, 'Borra el cumpleaños de Ana')
    expect(assistantCommandSummary(command, 'es', now).details).toContain('Se borran todas sus repeticiones')
  })

  it('no aplica una confirmación si el evento cambió mientras tanto', async () => {
    const command = await prepare(agenda, 'Borra el dentista')
    const changed = { ...agenda, calendarEvents: agenda.calendarEvents.map((item) => ({ ...item, title: `${item.title}!` })) }
    expect(() => run(changed, command)).toThrow('ha cambiado')
  })
})

describe('mover en la agenda', () => {
  const agenda = state({ calendarEvents: [event('Dentista', '2026-12-30', { reminders: [{ id: 'r', date: '2026-12-30', time: '16:00' }] }), event('Comprar pilas', '2026-12-29', { type: 'task', allDay: true, startTime: '00:00', endTime: '23:59' })] })
  const moved = async (text: string, title = 'Dentista') => (await say(agenda, text)).state.calendarEvents.find((item) => item.title === title)

  it('cambia día y hora, y conserva la duración y la antelación del aviso', async () => {
    expect(await moved('Mueve el dentista al viernes a las 11 de la mañana')).toMatchObject({ date: '2027-01-01', endDate: '2027-01-01', startTime: '11:00', endTime: '12:30', reminders: [{ date: '2027-01-01', time: '10:00' }] })
    expect(await moved('Pasa la cita del dentista al jueves')).toMatchObject({ date: '2026-12-31', startTime: '17:00', endTime: '18:30' })
    expect(await moved('Cambia el dentista del miércoles para mañana')).toMatchObject({ date: '2026-12-29' })
  })
  it.each([['Cambia la hora del dentista a las 6 de la tarde'], ['Cambia el dentista de las 5 a las 6']])('%s', async (text) => {
    expect(await moved(text)).toMatchObject({ date: '2026-12-30', startTime: '18:00' })
  })
  it('no descarta una franja sin hora', async () => {
    await expect(prepare(agenda, 'Cambia el dentista al jueves por la tarde')).rejects.toThrow('a cuándo')
  })
  it('una hora sin franja sigue en la misma mitad del día', async () => {
    expect(await moved('Cambia el dentista a las 6')).toMatchObject({ date: '2026-12-30', startTime: '18:00', endTime: '19:30' })
  })
  it('una tarea sin hora puede cambiar de día o recibir hora y aviso', async () => {
    expect(await moved('Pasa la tarea comprar pilas al viernes', 'Comprar pilas')).toMatchObject({ date: '2027-01-01', allDay: true, reminders: [] })
    expect(await moved('Mueve comprar pilas a mañana a las 7 de la tarde', 'Comprar pilas')).toMatchObject({ date: '2026-12-29', startTime: '19:00', endTime: '19:00', allDay: false, reminders: [{ date: '2026-12-29', time: '18:00' }] })
    await expect(prepare(agenda, 'Mueve comprar pilas a las 7')).rejects.toThrow('mañana o por la tarde')
  })
  it('rechaza el pasado y las series', async () => {
    await expect(prepare(agenda, 'Mueve el dentista a hoy a las 9 de la mañana')).rejects.toThrow('ya ha pasado')
    await expect(prepare(state({ calendarEvents: [event('Yoga', '2026-12-29', { recurrence: 'weekly' })] }), 'Mueve yoga al viernes')).rejects.toThrow('repetición')
  })
})

describe('notas y listas', () => {
  const note = (title: string, content: string, type = 'text') => ({ id: title, type, title, content, color: 'coral', archived: false, createdAt: now.toISOString(), updatedAt: now.toISOString() })
  const notes = state({ notes: [note('Compra', '- [ ] huevos\n- [x] pan', 'list'), note('Receta', 'harina')] })

  it('archiva la nota en lugar de destruirla', async () => {
    const result = await say(notes, 'Borra la nota receta')
    expect(result.state.notes.find((item) => item.title === 'Receta')).toMatchObject({ archived: true, content: 'harina' })
  })
  it('añade, tacha, quita y lee la lista de la compra', async () => {
    const content = async (text: string) => (await say(notes, text)).state.notes.find((item) => item.title === 'Compra')!.content
    expect(await content('Añade leche y pan integral a la lista de la compra')).toBe('- [ ] huevos\n- [x] pan\n- [ ] leche\n- [ ] pan integral')
    expect(await content('Añade a la lista de la compra café')).toBe('- [ ] huevos\n- [x] pan\n- [ ] café')
    expect(await content('Ya he comprado los huevos')).toBe('- [x] huevos\n- [x] pan')
    expect(await content('Apunta café en la lista')).toBe('- [ ] huevos\n- [x] pan\n- [ ] café')
    expect(await content('Tacha los huevos de la lista de la compra')).toBe('- [x] huevos\n- [x] pan')
    expect(await content('Quita los huevos de la lista')).toBe('- [x] pan')
    await expect(prepare(notes, 'Quita el arroz de la lista')).rejects.toThrow('no está en la lista')
    const { command } = await provider.interpret({ text: '¿Qué hay en la lista de la compra?', locale: 'es-ES', now: now.toISOString(), timeZone: 'Europe/Madrid' })
    expect(run(notes, validateAssistantCommand(command)).response).toBe('En «Compra» tienes: huevos.')
  })
  it('crea la lista si no existe', async () => {
    const result = await say(state({ notes: [] }), 'Añade leche a la lista de la compra')
    expect(result.state.notes[0]).toMatchObject({ type: 'list', title: 'Lista de la compra', content: '- [ ] leche' })
    expect((await say(result.state, 'Añade pan a la lista de la compra')).state.notes).toHaveLength(1)
  })
})

describe('alarmas', () => {
  const alarm = (time: string, enabled = true) => ({ id: time, label: 'Alarma', time, enabled, weekdays: [2, 3] })
  const clock = state({ alarms: [alarm('07:00'), alarm('20:00'), alarm('09:00', false)] })
  const times = async (text: string) => (await say(clock, text)).state.alarms.map((item) => `${item.time}${item.enabled ? '' : ' off'}`)

  it('las desactiva, activa, borra y cambia de hora', async () => {
    expect(await times('Quita la alarma de las 7')).toEqual(['07:00 off', '20:00', '09:00 off'])
    expect(await times('Apaga la alarma de las 8 de la tarde')).toEqual(['07:00', '20:00 off', '09:00 off'])
    expect(await times('Activa la alarma')).toEqual(['07:00', '20:00', '09:00'])
    expect(await times('Borra la alarma de las 8')).toEqual(['07:00', '09:00 off'])
    expect(await times('Cambia la alarma de las 7 a las 7 y media')).toEqual(['07:30', '20:00', '09:00 off'])
    expect(await times('Mueve la alarma de las 8 a las 9')).toEqual(['07:00', '21:00', '09:00 off'])
  })
  it('pregunta cuál si hay varias', async () => {
    await expect(prepare(clock, 'Quita la alarma')).rejects.toThrow('07:00, 20:00')
    await expect(prepare(clock, 'Quita la alarma de las 6')).rejects.toThrow('No he encontrado')
  })
})

describe('temporizadores', () => {
  const timer = (label: string, endsAt: string | null) => ({ id: label, label, durationSeconds: 600, remainingSeconds: 600, endsAt })
  const later = new Date(now.getTime() + 300_000).toISOString()

  it('cancela, pausa y reanuda', async () => {
    const running = state({ timers: [timer('Pasta', later)] })
    expect((await say(running, 'Para el temporizador')).state.timers).toEqual([])
    const paused = (await say(running, 'Pausa el temporizador')).state
    expect(paused.timers[0]).toMatchObject({ endsAt: null, remainingSeconds: 300 })
    expect((await say(paused, 'Reanuda el temporizador')).state.timers[0].endsAt).toBe(later)
  })
  it('distingue por nombre', async () => {
    const two = state({ timers: [timer('Pasta', later), timer('Horno', later)] })
    await expect(prepare(two, 'Cancela el temporizador')).rejects.toThrow('Pasta, Horno')
    expect((await say(two, 'Cancela el temporizador del horno')).state.timers.map((item) => item.label)).toEqual(['Pasta'])
  })
})
