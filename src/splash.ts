const LEAVE_MS = 350

/** Retira la pantalla de carga de `index.html` cuando los datos ya están listos. */
export function hideSplash() {
  const splash = document.getElementById('splash')
  if (!splash || splash.classList.contains('is-leaving')) return
  splash.classList.add('is-leaving')
  window.setTimeout(() => splash.remove(), LEAVE_MS)
}
