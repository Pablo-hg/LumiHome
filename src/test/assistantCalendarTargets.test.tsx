import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { executeAssistantCommand } from '../assistant/executor'
import { validateAssistantCommand } from '../assistant/contracts'
import { LocalAssistantProvider } from '../assistant/localProvider'
import { prepareAssistantCommand } from '../assistant/prepare'
import { spokenCalendarTargets } from '../assistant/spokenText'
import { recognizeAssistantSpeech, speakAssistantText } from '../assistant/voice'
import type { CalendarProviderId } from '../calendarSync/contracts'
import { DEFAULT_DASHBOARD_STATE } from '../dashboardState'
import { AssistantPage } from '../pages/AssistantPage'

vi.mock('../assistant/voice', () => ({
  recognizeAssistantSpeech: vi.fn(), speakAssistantText: vi.fn().mockResolvedValue(undefined),
  stopAssistantSpeech: vi.fn().mockResolvedValue(undefined), stopAssistantSpeechRecognition: vi.fn().mockResolvedValue(undefined),
}))
Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() })

const now = new Date('2026-12-23T09:00:00Z')
const request = 'Crea un evento para mañana de 10:00 a 11:00: dentista'
const args = { title: 'dentista', date: '2026-12-24', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid', startTime: '10:00', endTime: '11:00' }

const setup = (calendarProviders: CalendarProviderId[]) => {
  const onExecute = vi.fn().mockResolvedValue({ state: DEFAULT_DASHBOARD_STATE, response: 'Hecho.' })
  render(<AssistantPage enabled voiceEnabled readAloud={false} now={now} calendarProviders={calendarProviders} onExecute={onExecute} onOpenPage={() => undefined} onEditingChange={() => undefined} />)
  return onExecute
}
const say = async (...answers: string[]) => {
  for (const answer of answers) vi.mocked(recognizeAssistantSpeech).mockResolvedValueOnce(answer)
  fireEvent.click(screen.getByRole('button', { name: 'Iniciar dictado' }))
}

describe('Lumi pregunta dónde guardar un evento', () => {
  beforeEach(() => { vi.mocked(recognizeAssistantSpeech).mockReset(); vi.mocked(speakAssistantText).mockClear() })

  it.each([
    ['en Google', ['google']], ['en Outlook', ['outlook']], ['en los dos', ['google', 'outlook']], ['en Google y en Outlook', ['google', 'outlook']], ['en ambos', ['google', 'outlook']],
    ['solo aquí', []], ['en local', []], ['solo en la tablet', []], ['sí', null], ['no', null], ['cancelar', null],
  ])('entiende «%s»', (answer, expected) => expect(spokenCalendarTargets(answer)).toEqual(expected))

  it('por escrito muestra las casillas desmarcadas y envía lo elegido', async () => {
    const onExecute = setup(['google', 'outlook'])
    fireEvent.change(screen.getByRole('textbox'), { target: { value: request } })
    fireEvent.submit(screen.getByRole('textbox').closest('form')!)
    const google = await screen.findByRole('checkbox', { name: 'Google' })
    expect(google).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(google)
    expect(screen.getByText(/Se enviará a Google/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }))
    await waitFor(() => expect(onExecute).toHaveBeenCalledWith({ type: 'create_event', args: { ...args, sendTo: ['google'] } }))
  })

  it('por voz pregunta el destino y no envía nada fuera sin una confirmación aparte', async () => {
    const onExecute = setup(['google', 'outlook'])
    await say(request, 'en Google', 'cancelar')
    await waitFor(() => expect(speakAssistantText).toHaveBeenCalledWith(expect.stringContaining('También lo enviaré a Google. ¿Lo confirmas?'), expect.anything(), expect.anything()))
    expect(vi.mocked(speakAssistantText).mock.calls[0][0]).toContain('¿Lo guardo solo aquí, o también en Google, en Outlook o en los dos?')
    await waitFor(() => expect(speakAssistantText).toHaveBeenCalledWith(expect.stringContaining('Acción cancelada'), expect.anything(), expect.anything()))
    expect(onExecute).not.toHaveBeenCalled()
  })

  it.each([['los dos', ['google', 'outlook']], ['solo aquí', []]])('por voz guarda en «%s»', async (answer, sendTo) => {
    const onExecute = setup(['google', 'outlook'])
    await say(request, answer, 'sí')
    await waitFor(() => expect(onExecute).toHaveBeenCalledWith({ type: 'create_event', args: { ...args, sendTo } }))
  })

  it('sin cuentas conectadas mantiene la pregunta de siempre', async () => {
    const onExecute = setup([])
    await say(request, 'sí')
    await waitFor(() => expect(onExecute).toHaveBeenCalledWith({ type: 'create_event', args }))
    expect(vi.mocked(speakAssistantText).mock.calls[0][0]).toContain('¿Te parece bien o lo modificamos?')
  })

  it('acepta el destino en la propia petición, sin meterlo en el título', async () => {
    const ask = async (text: string) => validateAssistantCommand((await new LocalAssistantProvider().interpret({ text, locale: 'es-ES', now: now.toISOString(), timeZone: args.timeZone })).command)
    expect(await ask(`${request} y guárdalo en Google`)).toEqual({ type: 'create_event', args: { ...args, sendTo: ['google'] } })
    expect(await ask('Crea un evento para mañana de 10:00 a 11:00: reunión en Google')).toMatchObject({ args: { title: 'reunión en Google' } })
  })

  it('descarta una cuenta que no está conectada y guarda el destino en el evento', () => {
    const state = structuredClone(DEFAULT_DASHBOARD_STATE)
    state.calendarAccounts = [{ id: 'g', provider: 'google', email: '', displayName: '', status: 'connected', enabled: true, lastSyncedAt: null, error: null }]
    const command = prepareAssistantCommand(state, { type: 'create_event', args: { ...args, sendTo: ['google', 'outlook'] } }, now)
    expect(command).toEqual({ type: 'create_event', args: { ...args, sendTo: ['google'] } })
    const result = executeAssistantCommand(state, command, { now, homeWeatherLocation: null, homeWeatherForecast: null, createId: () => 'x' })
    expect(result.state.calendarEvents[0]).toMatchObject({ source: 'local', sendTo: ['google'] })
    expect(result.response).toContain('Se enviará a Google.')
  })
})
