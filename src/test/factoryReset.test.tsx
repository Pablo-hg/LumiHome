import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CalendarAccount } from '../calendarSync/contracts'
import { calendarRelay } from '../calendarSync/relayClient'
import { writeCalendarConnectionToken } from '../calendarSync/secretVault'
import { FactoryResetSetting } from '../components/settings/FactoryResetSetting'
import * as factoryReset from '../factoryReset'

const account: CalendarAccount = { id: 'g1', provider: 'google', email: 'ana@example.com', displayName: 'Ana', status: 'connected', enabled: true, lastSyncedAt: null, error: null }

describe('dejar la app de cero', () => {
  beforeEach(async () => {
    await writeCalendarConnectionToken('g1', 'token')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  const open = (accounts: CalendarAccount[]) => {
    render(<FactoryResetSetting accounts={accounts} />)
    fireEvent.click(screen.getByRole('button', { name: /Dejar la app de cero/ }))
  }

  it('no permite borrar sin marcar la confirmación y cancelar no borra nada', () => {
    const erase = vi.spyOn(factoryReset, 'eraseEverything').mockResolvedValue()
    open([])
    expect(screen.getByRole('button', { name: 'Borrar todo' })).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Dejar la app de cero/ }))
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    expect(erase).not.toHaveBeenCalled()
  })

  it('desconecta las cuentas antes de borrar', async () => {
    const erase = vi.spyOn(factoryReset, 'eraseEverything').mockResolvedValue()
    const disconnect = vi.spyOn(calendarRelay, 'disconnect').mockResolvedValue()
    open([account])
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Borrar todo' }))
    await waitFor(() => expect(erase).toHaveBeenCalledOnce())
    expect(disconnect).toHaveBeenCalledWith(account, 'token')
  })

  it('avisa si una cuenta no se puede desconectar y deja decidir', async () => {
    const erase = vi.spyOn(factoryReset, 'eraseEverything').mockResolvedValue()
    vi.spyOn(calendarRelay, 'disconnect').mockRejectedValue(new Error('sin red'))
    open([account])
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Borrar todo' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se ha podido desconectar Google')
    expect(erase).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Borrar igualmente' }))
    await waitFor(() => expect(erase).toHaveBeenCalledOnce())
  })

  it('en el navegador solo borra los datos de la app', () => {
    window.localStorage.setItem('pablo-tablet.dashboard.v17', '{}')
    window.localStorage.setItem('pablo-tablet.weather-cache.v1', '{}')
    window.localStorage.setItem('otra-web', 'x')
    factoryReset.clearBrowserData(window.localStorage)
    expect(Object.keys(window.localStorage)).toEqual(['otra-web'])
  })
})
