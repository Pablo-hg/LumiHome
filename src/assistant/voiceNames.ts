import { activeLocale, tx } from '../i18n'

export interface VoiceInfo { voiceURI: string; name: string; lang: string; localService: boolean }

// Android no indica el género. Orden y género según el catálogo de Readium (https://github.com/readium/speech).
// La posición fija el número: añade voces al final para no renombrar las existentes.
const GOOGLE_VOICES: Record<string, { female: string[]; male: string[] }> = {
  'es-es': { female: ['eee', 'eea', 'eec'], male: ['eed', 'eef'] },
  'es-us': { female: ['esc', 'sfb'], male: ['esd', 'esf'] },
  'en-gb': { female: ['gba', 'gbc', 'gbg'], male: ['rjs', 'gbb', 'gbd'] },
  'en-us': { female: ['tpc', 'iob', 'iog', 'tpf', 'sfg'], male: ['iom', 'iol', 'tpd'] },
  'en-au': { female: ['aua', 'auc'], male: ['aub', 'aud'] },
  'en-in': { female: ['ena', 'enc'], male: ['end', 'ene'] },
}
const REGIONS = Object.keys(GOOGLE_VOICES)

function identify(voice: VoiceInfo) {
  const [, region, id] = /^([a-z]{2}-[a-z]{2})-x-([a-z0-9]+)-(?:local|network)$/i.exec(voice.voiceURI)?.map((part) => part.toLowerCase()) ?? []
  if (!region) return null
  const known = GOOGLE_VOICES[region]
  const female = known?.female.indexOf(id) ?? -1
  const male = known?.male.indexOf(id) ?? -1
  return { key: `${region}-${id}`, region, gender: female >= 0 ? 'female' as const : male >= 0 ? 'male' as const : null, number: Math.max(female, male) + 1 }
}

const regionName = (lang: string) => {
  const code = lang.split('-')[1]?.toUpperCase()
  if (!code) return lang
  try { return new Intl.DisplayNames([activeLocale()], { type: 'region' }).of(code) ?? code } catch { return code }
}

const rank = (lang: string) => {
  const index = REGIONS.indexOf(lang.toLowerCase())
  return index < 0 ? REGIONS.length : index
}

/** La misma voz generada en la tablet, para cuando falla la conexión. */
export function localVoiceFor<T extends VoiceInfo>(voiceURI: string, voices: T[]) {
  const local = voiceURI.toLowerCase().replace(/-network$/, '-local')
  return local === voiceURI.toLowerCase() ? undefined : voices.find((voice) => voice.localService && voice.voiceURI.toLowerCase() === local)
}

/** Opciones con nombre legible. Se prefiere la versión con conexión, más natural; la local aparece si es la única o la elegida. */
export function assistantVoiceOptions(available: VoiceInfo[], selected = '') {
  // En español solo se ofrecen las de España; si el motor no tiene ninguna, se muestran las demás.
  const isSpain = (voice: VoiceInfo) => voice.lang.toLowerCase() === 'es-es'
  const voices = available.some(isSpain) ? available.filter((voice) => isSpain(voice) || voice.voiceURI === selected) : available
  const google = voices.map((voice) => ({ voice, id: identify(voice) }))
  const online = new Set(google.filter(({ voice, id }) => id && !voice.localService).map(({ id }) => id!.key))
  const regions = new Set(google.flatMap(({ id }) => id ? [id.region] : []))
  const shown = google.filter(({ voice, id }) => {
    if (voice.voiceURI === selected) return true
    if (id) return !voice.localService || !online.has(id.key)
    // «es-ES-language» es otro nombre de la voz de fábrica de esa región.
    return !(/-language$/i.test(voice.voiceURI) && regions.has(voice.lang.toLowerCase()))
  })
  const genders = { female: 0, male: 1 }
  shown.sort((a, b) => rank(a.voice.lang) - rank(b.voice.lang)
    || (a.id?.gender ? genders[a.id.gender] : 2) - (b.id?.gender ? genders[b.id.gender] : 2)
    || (a.id?.number ?? 0) - (b.id?.number ?? 0)
    || Number(a.voice.localService) - Number(b.voice.localService)
    || a.voice.voiceURI.localeCompare(b.voice.voiceURI))

  const severalRegions = new Set(shown.map(({ voice }) => voice.lang.toLowerCase())).size > 1
  const others = new Map<string, number>()
  return shown.map(({ voice, id }) => {
    const region = severalRegions ? ` · ${regionName(voice.lang)}` : ''
    let label = `${voice.name} (${voice.lang})`
    if (id?.gender) label = `${tx(id.gender === 'female' ? 'Femenina {{number}}' : 'Masculina {{number}}', { number: id.number })}${region}`
    else if (id || /-language$/i.test(voice.voiceURI)) {
      const key = id?.key ?? voice.voiceURI
      if (!others.has(key)) others.set(key, others.size + 1)
      label = `${tx('Otra voz {{number}}', { number: others.get(key) })}${region}`
    }
    return { value: voice.voiceURI, label: id && voice.localService ? `${label} · ${tx('sin Internet')}` : label }
  })
}
