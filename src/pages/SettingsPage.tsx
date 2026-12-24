import { useEffect, useState } from 'react'
import { BellRing, Bot, CalendarDays, Clock3, CloudSun, Ear, FileText, Home, Images, Languages, LogOut, Mic, Moon, Palette, RotateCw, Sparkles, SunMedium, Type, Volume2 } from 'lucide-react'
import { getAssistantVoices, speakAssistantText } from '../assistant/voice'
import { assistantVoiceOptions } from '../assistant/voiceNames'
import { requestWakeWordPermission, wakeWordSupported } from '../assistant/wakeWord'
import { MAX_USER_NAME_LENGTH, type DashboardPageId, type DashboardPreferences, type PageNavigationPosition, type PageNavigationStyle } from '../dashboardState'
import type { DashboardWidget, DashboardWidgetId } from '../widgetLayout'
import { playInteractionSound, previewDeviceVolume } from '../deviceSettings'
import { exitTabletApp } from '../kioskMode'
import { MobileAdminSettings } from '../MobileAdminSettings'
import { ScreensaverDelaySelect, ScreenTimeoutSelect, SettingsRange, SettingsTextSelect, SettingToggle, TimeSetting } from '../components/settings/SettingsControls'
import { ThemePicker } from '../components/settings/ThemePicker'
import { AppUpdateSettings } from '../components/settings/AppUpdateSettings'
import { LicensesSettings } from '../components/settings/LicensesSettings'
import { NotificationSettings } from '../components/settings/NotificationSettings'
import { FactoryResetSetting } from '../components/settings/FactoryResetSetting'
import type { CalendarAccount } from '../calendarSync/contracts'
import { tx, type SupportedLanguage } from '../i18n'
import type { TranslationKey } from '../i18n/translations'

export interface SettingsPageProps {
  preferences: DashboardPreferences
  widgets: DashboardWidget[]
  calendarAccounts: CalendarAccount[]
  onBack: () => void
  onPreferencesChange: (patch: Partial<DashboardPreferences>) => void
  onTogglePage: (pageId: DashboardPageId) => void
  nightModeActive: boolean
  onWidgetVisibilityChange: (widgetId: DashboardWidgetId, visible: boolean) => void
}

interface DashboardVisibilitySetting {
  label: TranslationKey
  pageId: Exclude<DashboardPageId, 'dashboard'>
  widgetId?: DashboardWidgetId
  widgetDetail?: TranslationKey
}

const DASHBOARD_VISIBILITY_SETTINGS: DashboardVisibilitySetting[] = [
  { label: 'Calendario', pageId: 'calendar', widgetId: 'agenda', widgetDetail: 'Resumen del mes y próximos eventos.' },
  { label: 'Reloj', pageId: 'clock', widgetId: 'clock', widgetDetail: 'Hora y fecha en el panel de inicio.' },
  { label: 'Tiempo', pageId: 'weather', widgetId: 'weather', widgetDetail: 'Previsión de la ubicación marcada como Casa.' },
  { label: 'Notas', pageId: 'notes', widgetId: 'notes', widgetDetail: 'Acceso a la nota destacada.' },
  { label: 'Asistente', pageId: 'assistant', widgetId: 'assistant', widgetDetail: 'Botón flotante disponible en las pantallas cuando el asistente está activo.' },
  { label: 'Galería', pageId: 'gallery' },
]

function dashboardIcon(id: DashboardWidgetId | DashboardPageId) {
  if (id === 'clock') return <Clock3 size={20} />
  if (id === 'calendar' || id === 'agenda') return <CalendarDays size={20} />
  if (id === 'gallery') return <Images size={20} />
  if (id === 'weather') return <CloudSun size={20} />
  if (id === 'assistant') return <Sparkles size={20} />
  return <FileText size={20} />
}

export function SettingsPage({ preferences, widgets, calendarAccounts, onBack, onPreferencesChange, onTogglePage, nightModeActive, onWidgetVisibilityChange }: SettingsPageProps) {
  return (
    <div className="settings-page page-enter">
      <header className="settings-header">
        <div><p className="eyebrow">LumiHome</p><h1>{tx('Ajustes')}</h1></div>
        <button type="button" className="btn back-button" onClick={onBack}>{tx('Volver al inicio')}</button>
      </header>

      <section className="settings-section settings-list" aria-labelledby="language-settings-title">
        <div className="section-heading">
          <div><p className="eyebrow">{tx('Personalización')}</p><h2 id="language-settings-title">{tx('Nombre e idioma')}</h2></div>
          <Languages size={22} />
        </div>
        <label className="settings-select-row">
          <span className="settings-copy"><strong>{tx('Tu nombre')}</strong><small>{tx('Aparece en el saludo de Inicio y de Lumi.')}</small></span>
          <input type="text" value={preferences.userName} maxLength={MAX_USER_NAME_LENGTH} autoComplete="off" autoCapitalize="words" onChange={(event) => onPreferencesChange({ userName: event.target.value })} />
        </label>
        <SettingsTextSelect<SupportedLanguage>
          label={tx('Idioma')}
          detail={tx('Elige el idioma de toda la aplicación y de la administración móvil.')}
          value={preferences.language}
          options={[
            { value: 'es', label: 'Español' },
            { value: 'en', label: 'English' },
          ]}
          onChange={(language) => onPreferencesChange({ language })}
        />
      </section>

      <section className="settings-section" aria-labelledby="appearance-settings-title">
        <div className="section-heading">
          <div><p className="eyebrow">{tx('Personalización')}</p><h2 id="appearance-settings-title">{tx('Apariencia')}</h2></div>
          <Palette size={22} />
        </div>
        <ThemePicker value={preferences.themeId} onChange={(themeId) => onPreferencesChange({ themeId })} />
      </section>

      <section className="settings-section" aria-labelledby="dashboard-settings-title">
        <div className="section-heading"><div><p className="eyebrow">Dashboard</p><h2 id="dashboard-settings-title">{tx('Widgets y páginas')}</h2></div><Home size={22} /></div>
        <div className="page-navigation-settings">
          <SettingsTextSelect<PageNavigationStyle>
            label={tx('Diseño del paginador')}
            value={preferences.pageNavigationStyle}
            options={[
              { value: 'dock', label: tx('Dock compacto') },
              { value: 'labels', label: tx('Barra con nombres') },
              { value: 'segmented', label: tx('Segmentado') },
              { value: 'minimal', label: tx('Línea mínima') },
            ]}
            onChange={(pageNavigationStyle) => onPreferencesChange({ pageNavigationStyle })}
          />
          <SettingsTextSelect<PageNavigationPosition>
            label={tx('Posición del dock')}
            value={preferences.pageNavigationPosition}
            options={[
              { value: 'bottom', label: tx('Abajo') },
              { value: 'top', label: tx('Arriba') },
              { value: 'left', label: tx('Izquierda') },
              { value: 'right', label: tx('Derecha') },
            ]}
            onChange={(pageNavigationPosition) => onPreferencesChange({ pageNavigationPosition })}
          />
          <SettingToggle
            icon={<Type size={20} />}
            title={tx('Mostrar nombre de la página')}
            detail={tx('Añade el nombre junto al icono en el paginador.')}
            checked={preferences.showPageNavigationLabels}
            onChange={(showPageNavigationLabels) => onPreferencesChange({ showPageNavigationLabels })}
          />
        </div>
        <div className="dashboard-visibility-list">
          {DASHBOARD_VISIBILITY_SETTINGS.map((setting) => (
            <div key={setting.pageId} className={`dashboard-visibility-row ${setting.widgetId ? '' : 'is-page-only'}`}>
              {setting.widgetId ? (
                <SettingToggle
                  icon={dashboardIcon(setting.widgetId)}
                  title={setting.widgetId === 'assistant' ? tx('Acceso flotante al asistente') : tx('Widget {{name}}', { name: tx(setting.label) })}
                  detail={setting.widgetDetail ? tx(setting.widgetDetail) : ''}
                  checked={widgets.find((current) => current.id === setting.widgetId)?.visible ?? false}
                  onChange={(visible) => onWidgetVisibilityChange(setting.widgetId!, visible)}
                />
              ) : null}
              <SettingToggle
                icon={dashboardIcon(setting.pageId)}
                title={tx('Página {{name}}', { name: tx(setting.label) })}
                detail={tx('Se abre al deslizar y desde el menú.')}
                checked={preferences.enabledPageIds.includes(setting.pageId)}
                onChange={() => onTogglePage(setting.pageId)}
              />
            </div>
          ))}
        </div>
        <div className="calendar-widget-options">
          <SettingToggle icon={<CalendarDays size={20} />} title={tx('Próximos festivos')} detail={tx('Muestra una sección separada en el widget de calendario cuando dispone de espacio.')} checked={preferences.showUpcomingCalendarHolidays} onChange={showUpcomingCalendarHolidays => onPreferencesChange({ showUpcomingCalendarHolidays })} />
        </div>
      </section>

      <section className="settings-section" aria-labelledby="assistant-settings-title">
        <div className="section-heading"><div><p className="eyebrow">{tx('Privacidad')}</p><h2 id="assistant-settings-title">{tx('Asistente')}</h2></div><Bot size={22} /></div>
        <div className="page-toggle-list assistant-settings-list">
          <SettingToggle icon={<Sparkles size={20} />} title={tx('Activar Asistente')} detail={tx('Las peticiones se procesan localmente y la conversación no se guarda. El dictado depende del servicio de voz del dispositivo o navegador.')} checked={preferences.assistantEnabled} onChange={(assistantEnabled) => onPreferencesChange({ assistantEnabled })} />
          <SettingToggle icon={<Mic size={20} />} title={tx('Entrada por voz')} detail={tx(preferences.assistantWakeWordEnabled ? 'Pulsa el botón o di «Hey Lumi».' : 'El micrófono solo se activa al pulsar el botón.')} checked={preferences.assistantVoiceEnabled} disabled={!preferences.assistantEnabled} onChange={(assistantVoiceEnabled) => onPreferencesChange({ assistantVoiceEnabled })} />
          <WakeWordSetting preferences={preferences} onPreferencesChange={onPreferencesChange} />
          <SettingToggle icon={<Volume2 size={20} />} title={tx('Leer respuestas automáticamente')} detail={tx('También puedes leer cada respuesta manualmente.')} checked={preferences.assistantReadAloud} disabled={!preferences.assistantEnabled} onChange={(assistantReadAloud) => onPreferencesChange({ assistantReadAloud })} />
        </div>
        <AssistantVoiceSettings language={preferences.assistantLanguage} voiceId={preferences.assistantVoices[preferences.assistantLanguage]} onLanguageChange={(assistantLanguage) => onPreferencesChange({ assistantLanguage })} onChange={(voiceId) => onPreferencesChange({ assistantVoices: { ...preferences.assistantVoices, [preferences.assistantLanguage]: voiceId } })} />
        <p className="settings-note assistant-privacy-note">{tx('Proveedor activo: local seguro · Límite: 30 peticiones por sesión · Historial: no guardado.')}</p>
      </section>

      <MobileAdminSettings />

      <section className="settings-section settings-list" aria-labelledby="display-settings-title">
        <div className="section-heading"><div><p className="eyebrow">{tx('Dispositivo')}</p><h2 id="display-settings-title">{tx('Pantalla')}</h2></div><SunMedium size={22} /></div>
        <div className={`night-mode-settings ${preferences.nightModeEnabled ? 'is-enabled' : ''} ${nightModeActive ? 'is-active' : ''}`}>
          <SettingToggle
            icon={<Moon size={20} />}
            title={nightModeActive ? tx('Modo nocturno activo') : tx('Modo nocturno automático')}
            detail={nightModeActive ? tx('Activo hasta las {{time}}.', { time: preferences.nightModeEnd }) : tx('Se activará a las {{time}}.', { time: preferences.nightModeStart })}
            checked={preferences.nightModeEnabled}
            onChange={(nightModeEnabled) => onPreferencesChange({ nightModeEnabled })}
          />
          {preferences.nightModeEnabled ? <div className="night-mode-controls">
            <div className="night-schedule" aria-label={tx('Horario del modo nocturno')}>
              <TimeSetting label={tx('Desde')} value={preferences.nightModeStart} onChange={(nightModeStart) => onPreferencesChange({ nightModeStart })} />
              <TimeSetting label={tx('Hasta')} value={preferences.nightModeEnd} onChange={(nightModeEnd) => onPreferencesChange({ nightModeEnd })} />
            </div>
            <SettingsRange icon={<SunMedium size={20} />} label={tx('Brillo nocturno')} value={preferences.nightBrightness} minimum={1} maximum={30} onChange={(nightBrightness) => onPreferencesChange({ nightBrightness })} />
            <SettingsRange icon={<Volume2 size={20} />} label={tx('Alarmas por la noche')} value={preferences.nightAlarmVolume} minimum={0} onChange={(nightAlarmVolume) => onPreferencesChange({ nightAlarmVolume })} />
            <SettingsRange icon={<Volume2 size={20} />} label={tx('Volumen nocturno')} value={preferences.nightMediaVolume} minimum={0} onChange={(nightMediaVolume) => onPreferencesChange({ nightMediaVolume })} />
          </div> : null}
        </div>
        <SettingToggle icon={<RotateCw size={20} />} title={tx('Rotación automática')} detail={tx(preferences.autoRotate ? 'La pantalla cambia al girar la tablet.' : 'La orientación actual permanecerá bloqueada.')} checked={preferences.autoRotate} onChange={(autoRotate) => onPreferencesChange({ autoRotate })} />
        <SettingToggle icon={<SunMedium size={20} />} title={tx(nightModeActive && preferences.autoBrightness ? 'Brillo automático en pausa' : 'Brillo automático')} detail={tx(nightModeActive && preferences.autoBrightness ? 'Se recuperará al terminar el horario nocturno.' : 'Adapta el brillo a la luz ambiental de la habitación.')} checked={preferences.autoBrightness} onChange={(autoBrightness) => onPreferencesChange({ autoBrightness })} />
        <SettingsRange icon={<SunMedium size={20} />} label={tx('Brillo')} value={preferences.brightness} minimum={10} disabled={preferences.autoBrightness} onChange={(brightness) => onPreferencesChange({ brightness })} />
        <SettingToggle icon={<SunMedium size={20} />} title={tx('Pantalla siempre encendida')} detail={tx('Evita que la tablet se suspenda mientras LumiHome está abierta.')} checked={preferences.keepScreenAwake} onChange={(keepScreenAwake) => onPreferencesChange({ keepScreenAwake })} />
        {!preferences.keepScreenAwake ? <ScreenTimeoutSelect value={preferences.screenTimeoutSeconds} onChange={(screenTimeoutSeconds) => onPreferencesChange({ screenTimeoutSeconds })} /> : null}
      </section>

      <section className="settings-section settings-list" aria-labelledby="sound-settings-title">
        <div className="section-heading"><div><p className="eyebrow">{tx('Dispositivo')}</p><h2 id="sound-settings-title">{tx('Sonido')}</h2></div><Volume2 size={22} /></div>
        <SettingsRange icon={<Volume2 size={20} />} label={tx('Volumen de alarmas')} value={preferences.alarmVolume} minimum={0} onChange={(alarmVolume) => { onPreferencesChange({ alarmVolume }); void previewDeviceVolume('alarm', alarmVolume) }} />
        <SettingsRange icon={<Volume2 size={20} />} label={tx('Volumen general')} value={preferences.mediaVolume} minimum={0} onChange={(mediaVolume) => { onPreferencesChange({ mediaVolume }); void playInteractionSound(mediaVolume) }} />
        <SettingToggle icon={<Volume2 size={20} />} title={tx('Sonido al interactuar')} detail={tx('Reproduce un toque breve al pulsar controles.')} checked={preferences.interactionSoundsEnabled} onChange={(interactionSoundsEnabled) => { onPreferencesChange({ interactionSoundsEnabled }); if (interactionSoundsEnabled) void playInteractionSound(preferences.mediaVolume) }} />
      </section>

      <div className="settings-compact-grid">
        <section className="settings-section settings-list compact-notifications" aria-labelledby="notification-settings-title">
          <div className="section-heading"><div><p className="eyebrow">{tx('Avisos')}</p><h2 id="notification-settings-title">{tx('Notificaciones')}</h2></div><BellRing size={22} /></div>
          <NotificationSettings />
        </section>

        <section className="settings-section settings-list compact-screensaver" aria-labelledby="screensaver-settings-title">
          <div className="section-heading"><div><p className="eyebrow">{tx('Inactividad')}</p><h2 id="screensaver-settings-title">{tx('Salvapantallas')}</h2></div><Images size={22} /></div>
          <SettingToggle icon={<Images size={20} />} title={tx('Salvapantallas de fotos')} detail={tx('Muestra las fotos elegidas cuando la tablet queda inactiva.')} checked={preferences.screensaverEnabled} onChange={(screensaverEnabled) => onPreferencesChange({ screensaverEnabled })} />
          {preferences.screensaverEnabled ? <ScreensaverDelaySelect value={preferences.screensaverDelaySeconds} onChange={(screensaverDelaySeconds) => onPreferencesChange({ screensaverDelaySeconds })} /> : null}
        </section>

        <section className="settings-section compact-updates" aria-label={tx('Actualizaciones')}>
          <AppUpdateSettings />
        </section>

        <section className="settings-section settings-list compact-system" aria-labelledby="system-settings-title">
          <div className="section-heading"><div><p className="eyebrow">{tx('Aplicación')}</p><h2 id="system-settings-title">{tx('Sistema')}</h2></div><LogOut size={22} /></div>
          <button type="button" className="settings-row exit-app-row" onClick={() => void exitTabletApp()}>
            <span className="settings-icon"><LogOut size={20} /></span>
            <span className="settings-copy"><strong>{tx('Salir de la app')}</strong><small>{tx('Desbloquear Android y cerrar LumiHome')}</small></span>
          </button>
          <FactoryResetSetting accounts={calendarAccounts} />
        </section>
      </div>

      <LicensesSettings />
    </div>
  )
}

function WakeWordSetting({ preferences, onPreferencesChange }: Pick<SettingsPageProps, 'preferences' | 'onPreferencesChange'>) {
  const [error, setError] = useState('')
  const supported = wakeWordSupported()
  const change = async (assistantWakeWordEnabled: boolean) => {
    setError('')
    try {
      if (assistantWakeWordEnabled) await requestWakeWordPermission()
      onPreferencesChange({ assistantWakeWordEnabled })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : tx('Activa el permiso de micrófono en Android para que Lumi pueda oírte.'))
    }
  }
  return <>
    <SettingToggle
      icon={<Ear size={20} />}
      title={tx('Responder a «Hey Lumi»')}
      detail={tx(supported ? 'El micrófono queda abierto con la aplicación en pantalla. El audio se analiza en la tablet, sin grabarlo ni enviarlo, hasta que dices «Hey Lumi».' : 'Disponible en la aplicación Android.')}
      checked={supported && preferences.assistantWakeWordEnabled}
      disabled={!supported || !preferences.assistantEnabled || !preferences.assistantVoiceEnabled}
      onChange={(enabled) => void change(enabled)}
    />
    {error ? <p className="settings-note" role="alert">{error}</p> : null}
  </>
}

export function AssistantVoiceSettings({ language, voiceId, onLanguageChange, onChange }: { language: SupportedLanguage; voiceId: string; onLanguageChange: (language: SupportedLanguage) => void; onChange: (voiceId: string) => void }) {
  const [voices, setVoices] = useState<Awaited<ReturnType<typeof getAssistantVoices>>>([])
  const [previewError, setPreviewError] = useState(false)
  useEffect(() => {
    let active = true
    const refresh = () => { void getAssistantVoices(language).then((available) => { if (active) setVoices(available) }).catch(() => { if (active) setVoices([]) }) }
    refresh()
    const synthesis = typeof window !== 'undefined' ? window.speechSynthesis : undefined
    synthesis?.addEventListener('voiceschanged', refresh)
    return () => { active = false; synthesis?.removeEventListener('voiceschanged', refresh) }
  }, [language])
  const available = voices.some((voice) => voice.voiceURI === voiceId)
  return <div className="assistant-voice-settings">
    <SettingsTextSelect label={tx('Idioma de Lumi')} detail={tx('El idioma de Lumi es independiente del idioma de la aplicación.')} value={language} options={[
      { value: 'es', label: tx('Español') },
      { value: 'en', label: tx('Inglés') },
    ]} onChange={onLanguageChange} />
    <SettingsTextSelect label={tx('Voz del asistente')} detail={tx('Elige y escucha una voz disponible para este idioma.')} value={voiceId} options={[
      { value: '', label: tx('Voz predeterminada') },
      ...(voiceId && !available ? [{ value: voiceId, label: tx('Voz guardada no disponible') }] : []),
      ...assistantVoiceOptions(voices, voiceId),
    ]} onChange={onChange} />
    <button type="button" className="btn" onClick={() => { setPreviewError(false); void speakAssistantText(language === 'en' ? 'Hello, I am Lumi. This is how my voice sounds.' : 'Hola, soy Lumi. Así suena mi voz.', voiceId, language).catch(() => setPreviewError(true)) }}>{tx('Escuchar muestra')}</button>
    {previewError ? <p role="alert">{tx('No se ha podido reproducir la muestra de voz.')}</p> : null}
  </div>
}
