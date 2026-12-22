import { beforeEach, describe, expect, it, vi } from 'vitest'
import { speakAssistantText, stopAssistantSpeech } from '../assistant/voice'

const speech = vi.hoisted(() => ({ speak: vi.fn(), stop: vi.fn(async () => {}) }))
vi.mock('@capacitor-community/text-to-speech', () => ({ TextToSpeech: { ...speech, getSupportedVoices: async () => ({ voices: [] }) } }))

describe('interrupción de la lectura de Lumi', () => {
  // The Android plugin discards its pending requests on stop(), so speak() never settles.
  beforeEach(() => { speech.speak.mockReset().mockReturnValue(new Promise(() => {})) })

  it('libera a quien espera la lectura cuando se detiene', async () => {
    const reading = speakAssistantText('Tarea creada')
    await vi.waitFor(() => expect(speech.speak).toHaveBeenCalledOnce())
    await stopAssistantSpeech()
    await expect(reading).resolves.toBeUndefined()
  })

  it('libera la lectura anterior cuando empieza otra', async () => {
    const first = speakAssistantText('Primera')
    await vi.waitFor(() => expect(speech.speak).toHaveBeenCalledOnce())
    void speakAssistantText('Segunda')
    await expect(first).resolves.toBeUndefined()
  })

  it('no empieza a leer si se detiene durante la preparación', async () => {
    const reading = speakAssistantText('Tarea creada')
    await stopAssistantSpeech()
    await reading
    expect(speech.speak).not.toHaveBeenCalled()
  })
})
