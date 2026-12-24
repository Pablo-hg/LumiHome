import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { DEFAULT_DASHBOARD_STATE, loadDashboardState } from '../dashboardState'

const NEW_INSTALL = JSON.stringify({ ...DEFAULT_DASHBOARD_STATE, preferences: { ...DEFAULT_DASHBOARD_STATE.preferences, userName: '', onboardingCompleted: false } })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

describe('bienvenida', () => {
  beforeEach(() => {
    window.localStorage.setItem('pablo-tablet.dashboard.v17', NEW_INSTALL)
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ results: [{ id: 7, name: 'Toledo', admin1: 'Castilla-La Mancha', country: 'España', latitude: 39.8, longitude: -4, timezone: 'Europe/Madrid' }] }) })))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('guarda el nombre y la ciudad, permite saltar pasos y entra en Inicio', async () => {
    render(<App />)
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    press('Empezar')
    fireEvent.change(screen.getByLabelText('Tu nombre'), { target: { value: ' Ana ' } })
    press('Siguiente')
    fireEvent.change(screen.getByLabelText('Buscar una ubicación'), { target: { value: 'Toledo' } })
    fireEvent.click(await screen.findByRole('button', { name: /Toledo/ }))
    press('Siguiente')
    expect(screen.getByRole('heading', { name: '¿Usas Google o Outlook?' })).toHaveFocus()
    press('Ahora no')
    fireEvent.click(screen.getByRole('radio', { name: /Nórdico/ }))
    press('Siguiente')
    press('Siguiente')
    expect(screen.getByRole('heading', { name: 'Todo listo, Ana' })).toBeVisible()
    press('Entrar en LumiHome')

    expect(screen.getByText(/^Buen[oa]s (días|tardes|noches), Ana$/)).toBeVisible()
    const saved = loadDashboardState()
    expect(saved.preferences).toMatchObject({ userName: 'Ana', onboardingCompleted: true, themeId: 'nordic' })
    expect(saved.weatherLocations.map((location) => location.name)).toEqual(['Toledo'])
    expect(saved.homeWeatherLocationId).toBe(saved.weatherLocations[0].id)
  })

  it('se puede saltar entera y saluda sin nombre', async () => {
    render(<App />)
    press('Saltar todo')
    await waitFor(() => expect(screen.getByText(/^Buen[oa]s (días|tardes|noches)$/)).toBeVisible())
    expect(loadDashboardState().preferences.onboardingCompleted).toBe(true)
  })
})
