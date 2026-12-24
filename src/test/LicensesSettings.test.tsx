import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import packageJson from '../../package.json'
import { LicensesSettings } from '../components/settings/LicensesSettings'
import { setAppLanguage } from '../i18n'
import { THIRD_PARTY_LICENSES } from '../licenses/thirdPartyLicenses'

describe('LicensesSettings', () => {
  beforeEach(() => setAppLanguage('es'))

  it('incluye el texto de licencia de todas las dependencias que van en la aplicación', () => {
    const names = THIRD_PARTY_LICENSES.map((item) => item.name)
    expect(names).toEqual(expect.arrayContaining(Object.keys(packageJson.dependencies)))
    for (const item of THIRD_PARTY_LICENSES) expect(item.text, item.name).toMatch(/copyright/i)
  })

  it('muestra créditos y licencias solo al pedirlo', async () => {
    const user = userEvent.setup()
    render(<LicensesSettings />)
    expect(screen.queryByText('Open-Meteo')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ver licencias' }))
    expect(screen.getByText('Open-Meteo')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /NanoHTTPD/ }))
    expect(screen.getByText(/Paul S\. Hawke/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ocultar licencias' }))
    expect(screen.queryByText('Open-Meteo')).not.toBeInTheDocument()
  })
})
