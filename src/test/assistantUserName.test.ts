import { describe, expect, it } from 'vitest'
import { validateAssistantCommand } from '../assistant/contracts'
import { executeAssistantCommand } from '../assistant/executor'
import { LocalAssistantProvider } from '../assistant/localProvider'
import { loadDashboardState } from '../dashboardState'

const now = new Date('2026-12-28T10:00:00+01:00')
const ask = async (text: string, locale: 'es-ES' | 'en-GB' = 'es-ES') => validateAssistantCommand((await new LocalAssistantProvider().interpret({ text, locale, now: now.toISOString(), timeZone: 'Europe/Madrid' })).command)
const answer = async (userName: string) => {
  const state = structuredClone(loadDashboardState())
  state.preferences.userName = userName
  return executeAssistantCommand(state, await ask('¿Cómo me llamo?'), { now, homeWeatherLocation: null, homeWeatherForecast: null, createId: () => 'id' }).response
}

describe('Lumi sabe cómo se llama el usuario', () => {
  it.each(['¿Cómo me llamo?', 'cómo me llamo', 'Lumi, ¿cómo me llamo?', '¿Sabes cómo me llamo?', '¿Cuál es mi nombre?', 'Dime mi nombre', '¿Quién soy?'])('%s', async (text) => {
    expect(await ask(text)).toEqual({ type: 'get_user_name', args: {} })
  })
  it.each(["What's my name?", 'What is my name?', 'Who am I?'])('%s', async (text) => {
    expect(await ask(text, 'en-GB')).toEqual({ type: 'get_user_name', args: {} })
  })
  it('responde con el nombre guardado o explica dónde escribirlo', async () => {
    expect(await answer(' Ana ')).toBe('Te llamas Ana.')
    expect(await answer('')).toContain('Ajustes')
  })
})
