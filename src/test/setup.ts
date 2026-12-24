import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'
import { DEFAULT_DASHBOARD_STATE } from '../dashboardState'
import { i18n } from '../i18n'

// Las pruebas parten de una app ya configurada; la bienvenida se prueba en WelcomePage.test.tsx.
DEFAULT_DASHBOARD_STATE.preferences.onboardingCompleted = true
DEFAULT_DASHBOARD_STATE.preferences.userName = 'Pablo'

afterEach(async () => {
  cleanup()
  window.localStorage.clear()
  await i18n.changeLanguage('es')
  document.documentElement.lang = 'es'
})

Object.defineProperty(window, 'matchMedia', {
  configurable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
})

Object.defineProperty(navigator, 'vibrate', {
  configurable: true,
  value: vi.fn(),
})

Object.defineProperties(HTMLElement.prototype, {
  setPointerCapture: { configurable: true, value: vi.fn() },
  releasePointerCapture: { configurable: true, value: vi.fn() },
  hasPointerCapture: { configurable: true, value: vi.fn(() => false) },
})
