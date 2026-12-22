import { useEffect, useState, type ReactNode } from 'react'
import { Trash2 } from 'lucide-react'
import { tx } from '../i18n'

/** Borrar pide un segundo toque; si no llega en unos segundos, el botón vuelve a su estado normal. */
export function ConfirmDeleteButton({ label, compact = false, short = false, icon = <Trash2 size={16} />, className = 'text-action danger', disabled = false, onDelete }: { label: string; compact?: boolean; short?: boolean; icon?: ReactNode; className?: string; disabled?: boolean; onDelete: () => void }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const timeout = window.setTimeout(() => setArmed(false), 4_000)
    return () => window.clearTimeout(timeout)
  }, [armed])
  return <button type="button" className={`${className} confirm-delete ${armed ? 'is-armed' : ''}`} disabled={disabled} aria-label={armed ? `${tx('Confirmar borrado')}: ${label}` : label} onBlur={() => setArmed(false)} onClick={() => armed ? onDelete() : setArmed(true)}>{armed && short ? null : icon}{armed ? tx(short ? '¿Borrar?' : 'Confirmar borrado') : compact ? null : label}</button>
}
