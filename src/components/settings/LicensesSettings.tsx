import { useState } from 'react'
import { Scale } from 'lucide-react'
import { tx } from '../../i18n'
import { DATA_CREDITS, THIRD_PARTY_LICENSES, type ThirdPartyLicense } from '../../licenses/thirdPartyLicenses'
import './LicensesSettings.css'

export function LicensesSettings() {
  const [open, setOpen] = useState(false)
  return (
    <section className="settings-section licenses-section" aria-labelledby="licenses-settings-title">
      <div className="section-heading">
        <div><p className="eyebrow">{tx('Aplicación')}</p><h2 id="licenses-settings-title">{tx('Licencias')}</h2></div>
        <Scale size={22} />
      </div>
      <p>{tx('LumiHome incluye programas y datos de otras personas. Aquí están sus autores y sus licencias.')}</p>
      <button type="button" className="btn" aria-expanded={open} aria-controls="licenses-list" onClick={() => setOpen(!open)}>
        {tx(open ? 'Ocultar licencias' : 'Ver licencias')}
      </button>
      {open ? <div id="licenses-list">
        <h3>{tx('Datos')}</h3>
        <ul>
          {DATA_CREDITS.map((credit) => (
            <li key={credit.name} className="license-credit">
              <strong>{credit.name}</strong>
              <span>{tx(credit.use)}</span>
              <small>{credit.url} · {credit.license}</small>
            </li>
          ))}
        </ul>
        <h3>{tx('Programas')}</h3>
        <ul>
          {THIRD_PARTY_LICENSES.map((item) => <LicenseItem key={item.name} item={item} />)}
        </ul>
      </div> : null}
    </section>
  )
}

// Es un botón y no <details>: con ratón, el gesto de cambiar de página captura el clic sobre <summary>.
function LicenseItem({ item }: { item: ThirdPartyLicense }) {
  const [open, setOpen] = useState(false)
  return (
    <li>
      <button type="button" className="license-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <strong>{item.name}</strong>
        <small>{item.license}</small>
      </button>
      {open ? <div className="license-text">
        {item.note ? <p>{tx(item.note)}</p> : null}
        <pre lang="en">{item.text.trim()}</pre>
      </div> : null}
    </li>
  )
}
