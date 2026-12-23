import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { calendarEventDuration } from '../calendarEventDuration'
import { externalEventForTablet } from '../calendarTimeZone'
import { CalendarEventDetails } from '../components/CalendarEventDetails'
import type { CalendarEvent } from '../dashboardState'
import type { SyncedCalendar } from '../calendarSync/contracts'

const event: CalendarEvent = {
  id: 'outlook:1', source: 'outlook', accountId: 'account', calendarId: 'work', externalId: '1', externalVersion: null, syncStatus: 'synced',
  type: 'event', recurrence: 'none', completed: false, title: 'Llamada con el equipo para cerrar el presupuesto', date: '2026-12-24', endDate: '2026-12-24',
  startTime: '10:00', endTime: '11:30', allDay: false, timeZone: 'UTC', location: 'Sala 2', notes: 'Primera línea\nSegunda línea', color: 'mint', reminders: [],
  createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z',
}
const calendars: SyncedCalendar[] = [{ id: 'c', accountId: 'account', provider: 'outlook', remoteId: 'work', name: 'Trabajo', color: 'mint', visible: true, readOnly: false }]
const show = (patch: Partial<CalendarEvent> = {}) => {
  const onClose = vi.fn()
  render(<CalendarEventDetails event={{ ...event, ...patch }} calendars={calendars} mark={null} onClose={onClose} />)
  return { onClose, dialog: screen.getByRole('dialog', { name: 'Detalles del evento' }) }
}

describe('ficha de un evento externo', () => {
  it('muestra el título completo, la fecha legible, la duración y el calendario de origen', () => {
    const { dialog } = show()
    expect(within(dialog).getByRole('heading', { name: event.title })).toBeInTheDocument()
    expect(dialog).toHaveTextContent('Jueves, 24 de diciembre')
    expect(dialog).toHaveTextContent('10:00 – 11:30 · 1 h 30 min')
    expect(dialog).toHaveTextContent('Sala 2')
    expect(dialog).toHaveTextContent('Trabajo · Outlook')
    expect(dialog).not.toHaveTextContent('UTC')
  })

  it('indica todo el día y omite los datos vacíos', () => {
    const { dialog } = show({ allDay: true, endDate: '2026-12-25', location: '', notes: '' })
    expect(dialog).toHaveTextContent('Jueves, 24 de diciembre – Viernes, 25 de diciembre')
    expect(dialog).toHaveTextContent('Todo el día')
    expect(screen.queryByLabelText('Lugar')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Notas')).not.toBeInTheDocument()
  })

  it('se cierra con el botón, con Escape y al tocar fuera, pero no al tocar la ficha', () => {
    const { dialog, onClose } = show()
    fireEvent.click(dialog)
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    fireEvent.keyDown(dialog, { key: 'Escape' })
    fireEvent.click(dialog.parentElement!)
    expect(onClose).toHaveBeenCalledTimes(3)
  })
})

it.each([['10:00', '10:30', '30 min'], ['10:00', '12:00', '2 h'], ['10:00', '10:00', '0 min']])('expresa la duración de %s a %s', (startTime, endTime, expected) => {
  expect(calendarEventDuration({ ...event, startTime, endTime })).toBe(expected)
})

it('conserva la duración al convertir el evento a la hora de la tablet', () => {
  expect(calendarEventDuration(externalEventForTablet(event))).toBe('1 h 30 min')
})
