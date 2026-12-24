import type { ReactNode } from 'react'
import { AlarmClock, BellRing, Check, Download, Mic, SunMedium } from 'lucide-react'
import type { useSystemPermissions } from '../../hooks/useSystemPermissions'
import { tx } from '../../i18n'
import type { TranslationKey } from '../../i18n/translations'
import { SYSTEM_PERMISSIONS, type SystemPermission } from '../../systemPermissions'
import './PermissionList.css'

const COPY: Record<SystemPermission, { icon: ReactNode; title: TranslationKey; detail: TranslationKey }> = {
  notifications: { icon: <BellRing size={20} />, title: 'Notificaciones', detail: 'Para que alarmas, temporizadores y recordatorios te avisen.' },
  microphone: { icon: <Mic size={20} />, title: 'Micrófono', detail: 'Para hablar con Lumi. «Hey Lumi» se activa después en Ajustes.' },
  exactAlarm: { icon: <AlarmClock size={20} />, title: 'Alarmas a su hora', detail: 'Para que Android no retrase los avisos.' },
  writeSettings: { icon: <SunMedium size={20} />, title: 'Ajustes de pantalla', detail: 'Para que la pantalla se apague cuando elijas.' },
  installUpdates: { icon: <Download size={20} />, title: 'Instalar actualizaciones', detail: 'Para instalar las versiones nuevas de LumiHome desde Ajustes.' },
}

export function PermissionList({ status, error, busy, missing, refresh, requestOne, requestAll }: ReturnType<typeof useSystemPermissions>) {
  if (status === null) return <p className="permission-note">{tx('Los permisos se piden en la aplicación Android.')}</p>
  if (!status) return error ? <p className="permission-note" role="alert">{tx('No se han podido comprobar los permisos.')} <button type="button" className="btn" onClick={() => void refresh()}>{tx('Reintentar')}</button></p> : null

  return <div className="permission-list">
    {missing.length > 1 ? <button type="button" className="btn permission-all" disabled={busy} onClick={() => void requestAll()}>{tx('Permitir todo')}</button> : null}
    {error === 'request' ? <p className="permission-note" role="alert">{tx('No se ha podido pedir el permiso. Inténtalo otra vez.')}</p> : null}
    <ul>
      {SYSTEM_PERMISSIONS.map((permission) => {
        const { icon, title, detail } = COPY[permission]
        return <li key={permission}>
          <span className="permission-icon" aria-hidden="true">{icon}</span>
          <span className="permission-copy"><strong>{tx(title)}</strong><small>{tx(detail)}</small></span>
          {status[permission]
            ? <span className="permission-granted"><Check size={18} aria-hidden="true" />{tx('Permitido')}</span>
            : <button type="button" className="btn" disabled={busy} aria-label={`${tx('Permitir')}: ${tx(title)}`} onClick={() => void requestOne(permission)}>{tx('Permitir')}</button>}
        </li>
      })}
    </ul>
  </div>
}
