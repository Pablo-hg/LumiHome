import { Check } from 'lucide-react'
import type { TOptions } from 'i18next'
import { CALENDAR_PROVIDERS } from '../calendarSync/publish'
import type { CalendarProviderId } from '../calendarSync/contracts'
import { providerLabel } from '../calendarSync/repository'
import type { TranslationKey } from '../i18n/translations'

interface Props {
  providers: CalendarProviderId[]
  value: CalendarProviderId[]
  error?: string
  tx: (key: TranslationKey, options?: TOptions) => string
  onChange: (value: CalendarProviderId[]) => void
}

/** Casillas para enviar un evento nuevo a las cuentas conectadas; sin marcar ninguna se queda en la tablet. */
export function CalendarPublishTargets({ providers, value, error, tx, onChange }: Props) {
  const chosen = value.map(providerLabel)
  return <div className="calendar-publish" role="group" aria-label={tx('Guardar también en')}>
    <strong>{tx('Guardar también en')}</strong>
    <div>{providers.map((provider) => {
      const checked = value.includes(provider)
      return <button key={provider} type="button" role="checkbox" aria-checked={checked} onClick={() => onChange(CALENDAR_PROVIDERS.filter((item) => item === provider ? !checked : value.includes(item)))}>
        <span aria-hidden="true">{checked ? <Check size={15} strokeWidth={3} /> : null}</span>{providerLabel(provider)}
      </button>
    })}</div>
    <small role={error ? 'alert' : undefined}>{error
      ? tx('No se ha podido enviar: {{error}}', { error })
      : chosen.length === 2 ? tx('Se enviará a Google y a Outlook. Después se cambia o se borra allí.')
        : chosen.length === 1 ? tx('Se enviará a {{name}}. Después se cambia o se borra allí.', { name: chosen[0] })
          : tx('Se guarda solo en esta tablet.')}</small>
  </div>
}
