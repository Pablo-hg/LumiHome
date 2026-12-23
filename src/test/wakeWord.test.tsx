import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { loadDashboardState, type DashboardPreferences } from '../dashboardState'

const wake = vi.hoisted(() => ({
  listener: null as (() => void) | null,
  setEnabled: vi.fn(async () => undefined),
  requestPermission: vi.fn(async () => undefined),
}))
const voice = vi.hoisted(() => ({ recognize: vi.fn(), speak: vi.fn(async () => undefined) }))

vi.mock('../assistant/wakeWord', () => ({
  wakeWordSupported: () => true,
  requestWakeWordPermission: wake.requestPermission,
  setWakeWordEnabled: wake.setEnabled,
  onWakeWord: (listener: () => void) => { wake.listener = listener; return () => { wake.listener = null } },
}))
vi.mock('../assistant/voice', async (original) => ({
  ...await original<typeof import('../assistant/voice')>(),
  recognizeAssistantSpeech: voice.recognize,
  speakAssistantText: voice.speak,
  stopAssistantSpeech: vi.fn(async () => undefined),
  stopAssistantSpeechRecognition: vi.fn(async () => undefined),
}))

const renderApp = (preferences: Partial<DashboardPreferences>) => {
  const state = structuredClone(loadDashboardState())
  state.preferences = { ...state.preferences, ...preferences }
  window.localStorage.setItem('pablo-tablet.dashboard.v17', JSON.stringify(state))
  render(<App />)
}

describe('activación con «Hey Lumi»', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() })
    voice.recognize.mockReturnValue(new Promise(() => undefined))
  })
  afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); wake.listener = null; window.localStorage.clear() })

  it('no abre el micrófono si el ajuste está desactivado', () => {
    renderApp({})
    expect(wake.setEnabled).not.toHaveBeenCalledWith(true)
    expect(wake.listener).toBeNull()
  })

  it.each(['Ir a Calendario', 'Ir a Notas', 'Ir a Galería'])('abre Lumi y escucha desde otra pantalla (%s)', async (page) => {
    const user = userEvent.setup()
    renderApp({ assistantWakeWordEnabled: true })
    expect(wake.setEnabled).toHaveBeenCalledWith(true)
    await user.click(screen.getByRole('button', { name: page }))

    act(() => wake.listener!())

    expect(screen.getByRole('dialog', { name: 'Asistente' })).toBeVisible()
    expect(screen.getByRole('status', { name: 'Escuchando' })).toBeVisible()
    expect(voice.recognize).toHaveBeenCalledOnce()
  })

  it('responde en la página de Lumi sin abrir la ventana flotante', async () => {
    const user = userEvent.setup()
    renderApp({ assistantWakeWordEnabled: true })
    await user.click(screen.getByRole('button', { name: 'Ir a Asistente' }))

    act(() => wake.listener!())

    await waitFor(() => expect(voice.recognize).toHaveBeenCalledOnce())
    expect(screen.queryByRole('dialog', { name: 'Asistente' })).not.toBeInTheDocument()
  })

  it('cierra la ventana al terminar, pero no mientras habla', async () => {
    vi.useFakeTimers()
    let finishSpeech = () => undefined as void
    voice.recognize.mockResolvedValue('¿Qué hora es?')
    voice.speak.mockReturnValue(new Promise<undefined>((resolve) => { finishSpeech = () => resolve(undefined) }))
    renderApp({ assistantWakeWordEnabled: true })

    await act(async () => { wake.listener!() })
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000) })
    expect(voice.speak).toHaveBeenCalledOnce()
    expect(screen.getByRole('dialog', { name: 'Asistente' })).toBeVisible()

    await act(async () => { finishSpeech() })
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000) })
    expect(screen.getByRole('dialog', { name: 'Asistente' })).toBeVisible()
    await act(async () => { await vi.advanceTimersByTimeAsync(6_000) })
    expect(screen.queryByRole('dialog', { name: 'Asistente' })).not.toBeInTheDocument()
  })

  it('pide el micrófono al activarlo y no lo activa si se deniega', async () => {
    const user = userEvent.setup()
    wake.requestPermission.mockRejectedValueOnce(new Error('Sin micrófono'))
    renderApp({})
    await user.click(screen.getByRole('button', { name: /Ajustes/ }))
    const toggle = screen.getByRole('switch', { name: /Responder a «Hey Lumi»/ })

    await user.click(toggle)
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin micrófono')
    expect(toggle).not.toBeChecked()

    await user.click(toggle)
    await waitFor(() => expect(toggle).toBeChecked())
    expect(wake.setEnabled).toHaveBeenLastCalledWith(true)
  })
})
