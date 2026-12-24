import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ArrowLeft, Check, MapPin, RefreshCw, Search, Sparkles, WifiOff } from 'lucide-react'
import { CalendarConnectionsPanel } from '../calendarSync/CalendarConnectionsPanel'
import type { CalendarAccount } from '../calendarSync/contracts'
import { providerLabel } from '../calendarSync/repository'
import { PermissionList } from '../components/settings/PermissionList'
import { ThemePicker } from '../components/settings/ThemePicker'
import { MAX_USER_NAME_LENGTH, type DashboardPreferences } from '../dashboardState'
import { useSystemPermissions } from '../hooks/useSystemPermissions'
import { useWeatherLocationSearch } from '../hooks/useWeatherLocationSearch'
import { tx, type SupportedLanguage } from '../i18n'
import type { TranslationKey } from '../i18n/translations'
import type { WeatherLocation } from '../weather'
import './WelcomePage.css'

const STEPS = ['language', 'name', 'location', 'accounts', 'theme', 'permissions', 'done'] as const
type Step = typeof STEPS[number]

const STEP_COPY: Record<Step, { title: TranslationKey; detail: TranslationKey }> = {
  language: { title: 'Te damos la bienvenida a LumiHome', detail: 'Vamos a dejarla a tu gusto en un par de minutos. Puedes saltarte cualquier paso y cambiarlo después en Ajustes.' },
  name: { title: '¿Cómo te llamas?', detail: 'Lumi te saludará por tu nombre. Se guarda solo en esta tablet.' },
  location: { title: '¿Dónde vives?', detail: 'Tu ciudad se guarda como Casa y sirve para mostrarte el tiempo.' },
  accounts: { title: '¿Usas Google o Outlook?', detail: 'Conecta tu cuenta para ver aquí sus eventos. Es opcional: el calendario de la tablet funciona sin ninguna.' },
  theme: { title: 'Elige un aspecto', detail: 'Toca un tema para verlo al momento.' },
  permissions: { title: 'Permisos de la tablet', detail: 'Android te preguntará por cada uno. Si alguno abre sus ajustes, actívalo y vuelve atrás.' },
  done: { title: 'Todo listo', detail: 'Las fotos, la voz de Lumi y la conexión con tu móvil te esperan en Ajustes y en sus páginas.' },
}

const NEEDS_INTERNET: Step[] = ['location', 'accounts']

function subscribeToConnection(notify: () => void) {
  window.addEventListener('online', notify)
  window.addEventListener('offline', notify)
  return () => {
    window.removeEventListener('online', notify)
    window.removeEventListener('offline', notify)
  }
}

export interface WelcomePageProps {
  preferences: DashboardPreferences
  accounts: CalendarAccount[]
  homeLocation: WeatherLocation | null
  onPreferencesChange: (patch: Partial<DashboardPreferences>) => void
  onHomeLocationChange: (location: WeatherLocation) => void
  onConnectAccount: (account: CalendarAccount, token: string) => Promise<void>
  onSyncAccount: (accountId: string) => Promise<void>
  onDisconnectAccount: (accountId: string) => Promise<void>
  onFinish: () => void
}

export function WelcomePage({ preferences, accounts, homeLocation, onPreferencesChange, onHomeLocationChange, onConnectAccount, onSyncAccount, onDisconnectAccount, onFinish }: WelcomePageProps) {
  const [index, setIndex] = useState(0)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const online = useSyncExternalStore(subscribeToConnection, () => navigator.onLine)
  const step = STEPS[index]
  const name = preferences.userName.trim()
  const permissions = useSystemPermissions()
  const answered = step === 'name' ? name !== '' : step === 'location' ? homeLocation !== null : step === 'accounts' ? accounts.length > 0 : step === 'permissions' ? permissions.missing.length === 0 : true

  useEffect(() => {
    if (index > 0) titleRef.current?.focus()
  }, [index])

  const next = () => {
    if (step === 'name') onPreferencesChange({ userName: name })
    if (step === 'done') onFinish()
    else setIndex(index + 1)
  }

  const chooseLanguage = (language: SupportedLanguage) => onPreferencesChange({ language, assistantLanguage: language })

  return <div className="welcome-page">
    <section className="welcome-card" key={step}>
      <header>
        <p className="eyebrow">{step === 'language' || step === 'done' ? 'LumiHome' : tx('Paso {{current}} de {{total}}', { current: index, total: STEPS.length - 2 })}</p>
        <h1 ref={titleRef} tabIndex={-1}>{step === 'done' && name ? tx('Todo listo, {{name}}', { name }) : tx(STEP_COPY[step].title)}</h1>
        <p>{tx(STEP_COPY[step].detail)}</p>
      </header>

      <div className="welcome-body">
        {NEEDS_INTERNET.includes(step) && !online ? <p className="welcome-offline" role="status"><WifiOff size={18} aria-hidden="true" />{tx('La tablet no tiene Internet. Conéctala al wifi desde los ajustes de Android o sigue y hazlo más tarde.')}</p> : null}

        {step === 'language' ? <div className="welcome-options" role="radiogroup" aria-label={tx('Idioma')}>
          {([['es', 'Español'], ['en', 'English']] as const).map(([value, label]) => <button key={value} type="button" role="radio" aria-checked={preferences.language === value} className={`welcome-option ${preferences.language === value ? 'is-selected' : ''}`} onClick={() => chooseLanguage(value)}>
            <strong lang={value}>{label}</strong>{preferences.language === value ? <Check size={18} aria-hidden="true" /> : null}
          </button>)}
        </div> : null}

        {step === 'name' ? <form onSubmit={(event) => { event.preventDefault(); next() }}>
          <input className="welcome-input" aria-label={tx('Tu nombre')} placeholder={tx('Tu nombre')} value={preferences.userName} maxLength={MAX_USER_NAME_LENGTH} autoComplete="off" autoCapitalize="words" enterKeyHint="next" onChange={(event) => onPreferencesChange({ userName: event.target.value })} />
        </form> : null}

        {step === 'location' ? <LocationStep homeLocation={homeLocation} onChoose={onHomeLocationChange} /> : null}

        {step === 'accounts' ? <CalendarConnectionsPanel accounts={accounts} onConnected={onConnectAccount} onSync={onSyncAccount} onDisconnect={onDisconnectAccount} /> : null}

        {step === 'theme' ? <ThemePicker value={preferences.themeId} onChange={(themeId) => onPreferencesChange({ themeId })} /> : null}

        {step === 'permissions' ? <PermissionList {...permissions} /> : null}

        {step === 'done' ? <ul className="welcome-summary">
          <li><Check size={18} aria-hidden="true" />{homeLocation ? tx('El tiempo de {{name}}', { name: homeLocation.name }) : tx('Tiempo: sin ubicación por ahora')}</li>
          <li><Check size={18} aria-hidden="true" />{accounts.length > 0 ? tx('Calendario: {{name}}', { name: accounts.map((account) => providerLabel(account.provider)).join(', ') }) : tx('Calendario: solo en esta tablet')}</li>
        </ul> : null}
      </div>

      <footer>
        {index > 0 ? <button type="button" className="btn welcome-back" onClick={() => setIndex(index - 1)}><ArrowLeft size={18} aria-hidden="true" />{tx('Atrás')}</button> : <button type="button" className="btn welcome-back" onClick={onFinish}>{tx('Saltar todo')}</button>}
        <ol className="welcome-progress" aria-hidden="true">{STEPS.map((item, position) => <li key={item} className={position <= index ? 'is-done' : ''} />)}</ol>
        <button type="button" className={`btn welcome-next ${answered ? 'is-primary' : ''}`} onClick={next}>{step === 'done' ? <Sparkles size={18} aria-hidden="true" /> : null}{tx(step === 'language' ? 'Empezar' : step === 'done' ? 'Entrar en LumiHome' : answered ? 'Siguiente' : 'Ahora no')}</button>
      </footer>
    </section>
  </div>
}

function LocationStep({ homeLocation, onChoose }: { homeLocation: WeatherLocation | null; onChoose: (location: WeatherLocation) => void }) {
  const { query, setQuery, results, isSearching, searchError } = useWeatherLocationSearch()
  return <>
    <div className="welcome-search">
      <Search size={19} aria-hidden="true" />
      <input className="welcome-input" aria-label={tx('Buscar una ubicación')} placeholder={tx('Ciudad o código postal')} value={query} maxLength={100} autoComplete="off" onChange={(event) => setQuery(event.target.value)} />
      {isSearching ? <RefreshCw className="is-spinning" size={18} aria-hidden="true" /> : null}
    </div>
    {searchError ? <p className="welcome-offline" role="alert">{searchError}</p> : null}
    {query.trim().length >= 2 ? <div className="welcome-results">
      {!isSearching && !searchError && results.length === 0 ? <p>{tx('No hay coincidencias.')}</p> : null}
      {results.map((location) => <button key={location.id} type="button" className="welcome-option" onClick={() => { onChoose(location); setQuery('') }}><MapPin size={18} aria-hidden="true" /><span><strong>{location.name}</strong><small>{[location.region, location.country].filter(Boolean).join(', ')}</small></span></button>)}
    </div> : homeLocation ? <div className="welcome-option is-selected"><MapPin size={18} aria-hidden="true" /><span><strong>{homeLocation.name}</strong><small>{[homeLocation.region, homeLocation.country].filter(Boolean).join(', ')}</small></span><Check size={18} aria-hidden="true" /></div> : null}
  </>
}
