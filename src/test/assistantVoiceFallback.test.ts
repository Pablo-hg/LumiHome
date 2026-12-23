import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { speakAssistantText } from '../assistant/voice'

const voices = ['es-es-x-eea-local', 'es-es-x-eea-network'].map((voiceURI) => ({ voiceURI, lang: 'es-ES', name: 'español', localService: voiceURI.endsWith('-local'), default: false }))
const speech = vi.hoisted(() => ({ speak: vi.fn(), stop: vi.fn(async () => {}) }))
vi.mock('@capacitor-community/text-to-speech', () => ({ TextToSpeech: { ...speech, getSupportedVoices: async () => ({ voices }) } }))

describe('voz con conexión de Lumi', () => {
  beforeEach(() => { speech.speak.mockReset().mockResolvedValue(undefined) })
  afterEach(() => vi.restoreAllMocks())

  it('repite la lectura con la misma voz en local si falla', async () => {
    speech.speak.mockRejectedValueOnce(new Error('sin servidor'))
    await speakAssistantText('Hola', 'es-es-x-eea-network', 'es')
    expect(speech.speak.mock.calls.map(([options]) => options.voice)).toEqual([1, 0])
  })

  it('usa directamente la local si no hay Internet', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await speakAssistantText('Hola', 'es-es-x-eea-network', 'es')
    expect(speech.speak.mock.calls.map(([options]) => options.voice)).toEqual([0])
  })

  it('avisa si falla una voz local', async () => {
    speech.speak.mockRejectedValue(new Error('fallo'))
    await expect(speakAssistantText('Hola', 'es-es-x-eea-local', 'es')).rejects.toThrow('fallo')
    expect(speech.speak).toHaveBeenCalledOnce()
  })
})
