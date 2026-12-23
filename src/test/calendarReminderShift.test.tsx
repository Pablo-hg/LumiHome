import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../App'
import { shiftReminders } from '../calendarReminderSchedule'
import { loadDashboardState } from '../dashboardState'

const storageKey = 'pablo-tablet.dashboard.v17'

describe('avisos al mover un evento', () => {
  beforeEach(() => window.localStorage.clear())

  it('conserva la distancia al evento también al cruzar la medianoche', () => {
    const reminders = [{ id: 'a', date: '2026-12-24', time: '23:30' }, { id: 'b', date: '2027-01-01', time: '00:15' }]
    expect(shiftReminders(reminders, 60)).toEqual([{ id: 'a', date: '2026-12-25', time: '00:30' }, { id: 'b', date: '2027-01-01', time: '01:15' }])
    expect(shiftReminders(reminders, -30)).toEqual([{ id: 'a', date: '2026-12-24', time: '23:00' }, { id: 'b', date: '2026-12-31', time: '23:45' }])
    expect(shiftReminders(reminders, 1440 * 7).map((item) => item.date)).toEqual(['2026-12-31', '2027-01-08'])
  })

  it('mueve los avisos y mantiene la duración al cambiar la hora en el editor', () => {
    const date = new Date()
    date.setDate(date.getDate() + 1)
    const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    const state = loadDashboardState()
    state.calendarEvents = [{ id: 'medico', source: 'local', accountId: null, calendarId: null, externalId: null, externalVersion: null, syncStatus: 'local', type: 'event', recurrence: 'none', completed: false, title: 'Médico', date: day, endDate: day, startTime: '09:00', endTime: '10:30', allDay: false, timeZone: 'Europe/Madrid', location: '', notes: '', color: 'sun', reminders: [{ id: 'aviso', date: day, time: '08:30' }], createdAt: '', updatedAt: '' }]
    window.localStorage.setItem(storageKey, JSON.stringify(state))
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Calendario' }))
    fireEvent.click(document.querySelector('.calendar-upcoming-event')!)
    const editor = within(screen.getByRole('dialog', { name: 'Editar evento' }))
    fireEvent.click(editor.getByRole('button', { name: /Recordatorios/ }))
    fireEvent.click(screen.getByRole('button', { name: '1 hora antes' }))
    fireEvent.click(screen.getByRole('button', { name: 'Volver al evento' }))
    expect(document.querySelector('.calendar-reminders-summary')).toHaveTextContent(/2 avisos · .*08:00/)
    fireEvent.click(document.querySelector('.calendar-boundary .time-picker-trigger')!)
    const picker = within(document.querySelector('.time-picker-dialog') as HTMLElement)
    fireEvent.change(picker.getByLabelText('Horas'), { target: { value: '21' } })
    fireEvent.click(picker.getByRole('button', { name: 'Aplicar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(loadDashboardState().calendarEvents[0]).toMatchObject({ startTime: '21:00', endTime: '22:30', reminders: [{ id: 'aviso', date: day, time: '20:30' }, { date: day, time: '20:00' }] })
  })
})
