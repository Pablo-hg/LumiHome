import { TimePicker } from '../TimePicker'
import type { CSSProperties, ReactNode } from 'react'
import { tx } from '../../i18n'

export function SettingToggle({
  icon,
  title,
  detail,
  checked,
  disabled = false,
  onChange,
}: {
  icon: ReactNode
  title: string
  detail: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <button type="button" className={`settings-row toggle-row ${disabled ? 'is-disabled' : ''}`} role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}>
      <span className="settings-icon">{icon}</span>
      <span className="settings-copy"><strong>{title}</strong><small>{detail}</small></span>
      <span className={`toggle ${checked ? 'is-on' : ''}`} aria-hidden="true"><span /></span>
    </button>
  )
}

export function SettingsSelect({
  label,
  value,
  options,
  suffix,
  onChange,
}: {
  label: string
  value: number
  options: number[]
  suffix: string
  onChange: (value: number) => void
}) {
  return (
    <label className="settings-select-row">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {options.map((option) => <option key={option} value={option}>{option}{suffix}</option>)}
      </select>
    </label>
  )
}

export function SettingsTextSelect<T extends string>({
  label,
  detail,
  value,
  options,
  onChange,
}: {
  label: string
  detail?: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <label className="settings-select-row">
      <span className="settings-copy"><strong>{label}</strong>{detail ? <small>{detail}</small> : null}</span>
      <select value={value} onChange={(event) => onChange(event.target.value as T)}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  )
}

export function SettingsRange({ icon, label, value, minimum, maximum = 100, disabled = false, onChange }: { icon: ReactNode; label: string; value: number; minimum: number; maximum?: number; disabled?: boolean; onChange: (value: number) => void }) {
  return (
    <label className={`settings-row settings-range-row ${disabled ? 'is-disabled' : ''}`}>
      <span className="settings-icon">{icon}</span>
      <span className="settings-range-content">
        <span><strong>{label}</strong><output>{value}%</output></span>
        <input type="range" style={{ '--range-fill': `${((value - minimum) / (maximum - minimum)) * 100}%` } as CSSProperties} min={minimum} max={maximum} step="1" value={value} disabled={disabled} onChange={(event) => onChange(Number(event.target.value))} />
      </span>
    </label>
  )
}

export function TimeSetting({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <TimePicker label={label} value={value} onChange={onChange} />
}

function DurationSelect({ title, detail, value, options, onChange }: { title: string; detail: string; value: number; options: { value: number; label: string }[]; onChange: (value: number) => void }) {
  return (
    <label className="settings-row timeout-select-row">
      <span className="settings-copy"><strong>{title}</strong><small>{detail}</small></span>
      <select value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  )
}

export function ScreenTimeoutSelect({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return <DurationSelect title={tx('Apagar pantalla tras')} detail={tx('Tiempo sin interacción antes de bloquearse.')} value={value} onChange={onChange} options={[
    { value: 30, label: tx('30 segundos') },
    { value: 60, label: tx('1 minuto') },
    { value: 120, label: tx('2 minutos') },
    { value: 300, label: tx('5 minutos') },
    { value: 600, label: tx('10 minutos') },
  ]} />
}

export function ScreensaverDelaySelect({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return <DurationSelect title={tx('Activar tras')} detail={tx('Tiempo sin tocar la pantalla.')} value={value} onChange={onChange} options={[
    { value: 30, label: tx('30 segundos') },
    { value: 60, label: tx('1 minuto') },
    { value: 180, label: tx('3 minutos') },
    { value: 300, label: tx('5 minutos') },
    { value: 600, label: tx('10 minutos') },
  ]} />
}
