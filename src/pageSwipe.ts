const PROTECTED = '[data-swipe-block], .page-indicators, [role="dialog"], [role="alertdialog"], input[type="range"], [role="slider"], .toggle, .alarm-toggle'
const TEXT_FIELD = 'input:not([type="checkbox"], [type="radio"], [type="button"]), textarea, [contenteditable]:not([contenteditable="false"])'
export const INTERACTIVE = 'button, a, input, textarea, select, [role="button"], [role="switch"], [role="slider"], [contenteditable]:not([contenteditable="false"])'

/**
 * Indica si un gesto que empieza en `target` no debe cambiar de página.
 * Se puede deslizar desde cualquier sitio salvo donde el arrastre horizontal ya
 * sirve para algo: controles deslizantes, zonas con scroll lateral, lienzos y
 * asas de arrastre, o un texto que se está editando.
 */
export function blocksPageSwipe(target: HTMLElement, root: HTMLElement, touch: boolean) {
  if (target.closest(PROTECTED)) return true
  const field = target.closest<HTMLElement>(TEXT_FIELD)
  // Con ratón, arrastrar sobre un campo selecciona texto aunque no tuviera el foco.
  if (field && !touch) return true
  if (field && field === document.activeElement && ((field as HTMLInputElement).value ?? field.textContent)) return true
  for (let element: HTMLElement | null = target; element && element !== root; element = element.parentElement) {
    const { overflowX, touchAction } = getComputedStyle(element)
    if (touchAction === 'none') return true
    if ((overflowX === 'auto' || overflowX === 'scroll') && element.scrollWidth - element.clientWidth > 8) return true
  }
  return false
}
