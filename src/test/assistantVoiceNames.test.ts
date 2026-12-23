import { describe, expect, it } from 'vitest'
import { assistantVoiceOptions } from '../assistant/voiceNames'
import { setAppLanguage } from '../i18n'

const voice = (voiceURI: string, lang: string) => ({ voiceURI, lang, name: 'español', localService: !voiceURI.endsWith('-network') })
const labels = (options: { label: string }[]) => options.map((option) => option.label)

describe('nombres de las voces de Lumi', () => {
  const tablet = [
    voice('es-ES-language', 'es-ES'), voice('es-es-x-eea-local', 'es-ES'), voice('es-es-x-eea-network', 'es-ES'),
    voice('es-es-x-eed-local', 'es-ES'), voice('es-es-x-eee-local', 'es-ES'), voice('es-es-x-eef-local', 'es-ES'),
    voice('es-us-x-esd-network', 'es-US'), voice('es-us-x-sfb-local', 'es-US'),
  ]

  it('en español ofrece solo las voces de España, sin repetir la versión local', () => {
    expect(labels(assistantVoiceOptions([...tablet].reverse()))).toEqual([
      'Femenina 1 · sin Internet', 'Femenina 2', 'Masculina 1 · sin Internet', 'Masculina 2 · sin Internet',
    ])
  })

  it('conserva en la lista la voz local que ya estaba elegida', () => {
    const options = assistantVoiceOptions(tablet, 'es-es-x-eea-local')
    expect(options).toContainEqual({ value: 'es-es-x-eea-network', label: 'Femenina 2' })
    expect(options).toContainEqual({ value: 'es-es-x-eea-local', label: 'Femenina 2 · sin Internet' })
  })

  it('conserva una voz de otro país ya elegida e indica los países', () => {
    expect(labels(assistantVoiceOptions(tablet, 'es-us-x-esd-network'))).toEqual(expect.arrayContaining(['Femenina 2 · España', 'Masculina 1 · Estados Unidos']))
    expect(labels(assistantVoiceOptions(tablet, 'es-us-x-esd-network'))).toHaveLength(5)
  })

  it('no inventa el género de una voz desconocida', () => {
    expect(labels(assistantVoiceOptions([voice('es-us-x-zzz-local', 'es-US'), voice('es-MX-language', 'es-MX')]))).toEqual(['Otra voz 1 · Estados Unidos · sin Internet', 'Otra voz 2 · México'])
    expect(labels(assistantVoiceOptions([{ ...voice('google-es', 'es-ES'), name: 'Google español' }]))).toEqual(['Google español (es-ES)'])
  })

  it('traduce los nombres al idioma de la aplicación', async () => {
    await setAppLanguage('en')
    expect(labels(assistantVoiceOptions([voice('en-gb-x-rjs-local', 'en-GB')]))).toEqual(['Male 1 · offline'])
  })
})
