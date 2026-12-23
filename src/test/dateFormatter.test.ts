import { afterEach, expect, it } from 'vitest'
import { dateFormatter, setAppLanguage } from '../i18n'

afterEach(() => setAppLanguage('es'))

it('reutiliza los formatos de fecha y los cambia con el idioma', async () => {
  const day = new Date(2026, 11, 22, 12)
  await setAppLanguage('es')
  const spanish = dateFormatter({ month: 'long' })
  expect(dateFormatter({ month: 'long' })).toBe(spanish)
  expect(spanish.format(day)).toBe('diciembre')
  await setAppLanguage('en')
  expect(dateFormatter({ month: 'long' }).format(day)).toBe('December')
})
