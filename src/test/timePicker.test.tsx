import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TimePicker } from '../components/TimePicker'

describe('selector de hora en 24 horas', () => {
  it('muestra la hora guardada sin AM ni PM', () => {
    render(<TimePicker label="Hora" value="19:05" onChange={() => {}} />)
    expect(screen.getByRole('button', { name: 'Hora 19:05' })).toHaveTextContent(/^19:05$/)
  })

  it('pasa de las 23 a las 00 y guarda con dos cifras', () => {
    const onChange = vi.fn()
    render(<TimePicker label="Hora" value="23:30" onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Hora 23:30' }))
    fireEvent.click(screen.getByRole('button', { name: 'Subir hora' }))
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }))
    expect(onChange).toHaveBeenCalledWith('00:30')
  })

  it('no acepta horas fuera de rango', () => {
    render(<TimePicker label="Hora" value="08:00" onChange={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Hora 08:00' }))
    fireEvent.change(screen.getByLabelText('Horas'), { target: { value: '24' } })
    expect(screen.getByRole('button', { name: 'Aplicar' })).toBeDisabled()
  })
})
