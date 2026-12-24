import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Capacitor } from '@capacitor/core'
import { RefreshCw, RotateCcw, TriangleAlert } from 'lucide-react'
import type { CalendarAccount } from '../../calendarSync/contracts'
import { providerLabel } from '../../calendarSync/repository'
import { disconnectAccountsForReset, eraseEverything } from '../../factoryReset'
import { tx } from '../../i18n'
import './FactoryResetSetting.css'

export function FactoryResetSetting({ accounts }: { accounts: CalendarAccount[] }) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [container, setContainer] = useState<Element | null>(null)
  const [understood, setUnderstood] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notDisconnected, setNotDisconnected] = useState<CalendarAccount[]>([])
  const [error, setError] = useState('')

  const close = () => {
    if (busy) return
    setContainer(null)
    setUnderstood(false)
    setNotDisconnected([])
    setError('')
    triggerRef.current?.focus()
  }

  const erase = async () => {
    setBusy(true)
    setError('')
    try {
      // La segunda pulsación borra aunque alguna cuenta siga sin poder desconectarse.
      if (notDisconnected.length === 0) {
        const failed = await disconnectAccountsForReset(accounts)
        if (failed.length > 0) {
          setNotDisconnected(failed)
          setBusy(false)
          return
        }
      }
      await eraseEverything()
    } catch (reason) {
      setError(reason instanceof Error && reason.message ? reason.message : tx('No se han podido borrar los datos.'))
      setBusy(false)
    }
  }

  return <>
    <button ref={triggerRef} type="button" className="settings-row exit-app-row" onClick={(event) => setContainer(event.currentTarget.closest('.tablet-shell') ?? document.body)}>
      <span className="settings-icon"><RotateCcw size={20} /></span>
      <span className="settings-copy"><strong>{tx('Dejar la app de cero')}</strong><small>{tx('Borra todos los datos y vuelve a la bienvenida')}</small></span>
    </button>
    {container ? createPortal(<div className="factory-reset" data-swipe-block role="dialog" aria-modal="true" aria-labelledby="factory-reset-title" onKeyDown={(event) => { if (event.key === 'Escape') close() }}>
      <section>
        <TriangleAlert className="factory-reset-icon" size={30} aria-hidden="true" />
        <h2 id="factory-reset-title">{tx('¿Dejar la app de cero?')}</h2>
        <p>{tx('LumiHome quedará como recién instalada. Se borrará de esta tablet:')}</p>
        <ul>
          <li>{tx('Notas, alarmas, temporizadores y eventos del calendario local')}</li>
          <li>{tx('Las copias de tus fotos guardadas en LumiHome, no las originales')}</li>
          <li>{tx('Tu nombre, las ubicaciones, los ajustes y los permisos')}</li>
          <li>{tx('Las cuentas conectadas y los móviles vinculados')}</li>
        </ul>
        <p>{tx('En Google y Outlook no se borra ningún evento.')}{Capacitor.isNativePlatform() ? ` ${tx('Al terminar, la app se cerrará: vuelve a abrirla para empezar.')}` : ''}</p>
        <label className="factory-reset-check">
          <input type="checkbox" checked={understood} disabled={busy} onChange={(event) => setUnderstood(event.target.checked)} autoFocus />
          <span>{tx('Entiendo que no se puede deshacer')}</span>
        </label>
        {notDisconnected.length > 0 ? <p className="factory-reset-warning" role="alert">{tx('No se ha podido desconectar {{name}}. Comprueba Internet y cancela para intentarlo más tarde, o borra igualmente y retira el acceso a LumiHome desde tu cuenta.', { name: notDisconnected.map((account) => providerLabel(account.provider)).join(', ') })}</p> : null}
        {error ? <p className="factory-reset-warning" role="alert">{error}</p> : null}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={close}>{tx('Cancelar')}</button>
          <button type="button" className="btn factory-reset-confirm" disabled={!understood || busy} onClick={() => void erase()}>{busy ? <RefreshCw className="is-spinning" size={17} aria-hidden="true" /> : null}{tx(busy ? 'Borrando…' : notDisconnected.length > 0 ? 'Borrar igualmente' : 'Borrar todo')}</button>
        </footer>
      </section>
    </div>, container) : null}
  </>
}
