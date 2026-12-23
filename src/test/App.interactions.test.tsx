import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { loadDashboardState } from '../dashboardState'

const storageKey = 'pablo-tablet.dashboard.v17'
const touch = (clientX: number, clientY: number, identifier = 1) => ({ clientX, clientY, identifier })

describe('accesibilidad del salvapantallas', () => {
  afterEach(() => vi.useRealTimers())

  it.each(['Enter', ' ', 'Escape'])('recupera el foco al cerrar con %s', key => {
    vi.useFakeTimers()
    const state = loadDashboardState()
    state.preferences.screensaverEnabled = true
    state.preferences.screensaverDelaySeconds = 30
    state.alarms = []
    state.timers = []
    window.localStorage.setItem(storageKey, JSON.stringify(state))
    render(<App />)

    const dashboard = screen.getByRole('button', { name: 'Ir a Inicio' })
    dashboard.focus()
    act(() => vi.advanceTimersByTime(30_000))
    const screensaver = screen.getByRole('button', { name: 'Cerrar salvapantallas' })
    expect(screensaver).toHaveFocus()
    expect(screensaver.querySelector('.gallery-screensaver-agenda') !== null).toBe(!screensaver.classList.contains('without-agenda'))
    expect(fireEvent.keyDown(screensaver, { key: 'Tab' })).toBe(false)
    fireEvent.keyDown(screensaver, { key })

    expect(screensaver).not.toBeInTheDocument()
    expect(dashboard).toHaveFocus()
  })
})

describe('protección de gestos de navegación', () => {
  beforeEach(() => {
    window.localStorage.clear()
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() })
  })

  it('no cambia de página al desplazar primero en vertical y terminar en horizontal', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Calendario' }))
    const surface = screen.getByText('Tu agenda')
    fireEvent.touchStart(surface, { touches: [touch(500, 200)], changedTouches: [touch(500, 200)] })
    fireEvent.touchMove(surface, { touches: [touch(500, 250)], changedTouches: [touch(500, 250)] })
    fireEvent.touchEnd(surface, { touches: [], changedTouches: [touch(350, 255)] })
    expect(screen.getByText('Tu agenda')).toBeVisible()
  })

  it('cancela el deslizamiento cuando interviene un segundo dedo', () => {
    render(<App />)
    const surface = screen.getByText(/^Buen[oa]s (días|tardes|noches), Pablo$/)
    fireEvent.touchStart(surface, { touches: [touch(500, 200)], changedTouches: [touch(500, 200)] })
    fireEvent.touchStart(surface, { touches: [touch(500, 200), touch(520, 220, 2)], changedTouches: [touch(520, 220, 2)] })
    fireEvent.touchEnd(surface, { touches: [touch(500, 200)], changedTouches: [touch(350, 220, 2)] })
    fireEvent.touchEnd(surface, { touches: [], changedTouches: [touch(350, 200)] })
    expect(screen.getByText(/^Buen[oa]s (días|tardes|noches), Pablo$/)).toBeVisible()
  })

  it('no completa el gesto con un identificador de contacto diferente', () => {
    render(<App />)
    const surface = screen.getByText(/^Buen[oa]s (días|tardes|noches), Pablo$/)
    fireEvent.touchStart(surface, { touches: [touch(500, 200)], changedTouches: [touch(500, 200)] })
    fireEvent.touchEnd(surface, { touches: [], changedTouches: [touch(350, 200, 2)] })
    expect(screen.getByText(/^Buen[oa]s (días|tardes|noches), Pablo$/)).toBeVisible()
  })

  it('permite seleccionar texto en una nota sin cambiar de página ni quitarle el foco', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Notas' }))
    fireEvent.click(screen.getByRole('button', { name: 'Nueva nota' }))
    fireEvent.click(screen.getByRole('button', { name: /^Texto/ }))
    const editor = document.querySelector<HTMLTextAreaElement>('.note-editor textarea')!
    fireEvent.change(editor, { target: { value: 'Texto que se está editando' } })
    editor.focus()
    fireEvent.touchStart(editor, { touches: [touch(500, 200)], changedTouches: [touch(500, 200)] })
    fireEvent.touchEnd(editor, { touches: [], changedTouches: [touch(350, 200)] })
    expect(editor).toHaveFocus()
    expect(editor).toBeVisible()
  })

  it('no navega con el botón secundario del ratón', () => {
    render(<App />)
    const surface = screen.getByText(/^Buen[oa]s (días|tardes|noches), Pablo$/)
    fireEvent.pointerDown(surface, { pointerType: 'mouse', button: 2, isPrimary: true, pointerId: 1, clientX: 500, clientY: 200 })
    fireEvent.pointerUp(surface, { pointerType: 'mouse', button: 2, isPrimary: true, pointerId: 1, clientX: 350, clientY: 200 })
    expect(screen.getByText(/^Buen[oa]s (días|tardes|noches), Pablo$/)).toBeVisible()
  })

  it('protege los botones del mes y mantiene el deslizamiento desde los días', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Calendario' }))
    const previousMonth = screen.getByRole('button', { name: 'Mes anterior' })
    fireEvent.touchStart(previousMonth, { touches: [touch(500, 200)], changedTouches: [touch(500, 200)] })
    fireEvent.touchEnd(previousMonth, { touches: [], changedTouches: [touch(350, 200)] })
    expect(screen.getByText('Tu agenda')).toBeVisible()
    const day = document.querySelector('.calendar-month-grid > button')!
    fireEvent.touchStart(day, { touches: [touch(500, 200)], changedTouches: [touch(500, 200)] })
    fireEvent.touchEnd(day, { touches: [], changedTouches: [touch(350, 200)] })
    expect(screen.getByText('Reloj', { selector: '.welcome' })).toBeVisible()
  })

  it.each([
    ['un día del calendario', '.calendar-widget-month-grid > button'],
    ['los próximos eventos', '.calendar-widget-agenda .calendar-event-line'],
    ['el widget de Tiempo', '.responsive-weather-widget'],
    ['el título de una nota', '.notes-widget-note-title'],
    ['el texto de una nota', '.notes-widget-note-body'],
  ])('en Inicio cambia de página al deslizar desde %s, y no al mover en vertical', (_name, selector) => {
    const state = structuredClone(loadDashboardState())
    state.preferences.showUpcomingCalendarHolidays = true
    state.notes = [{ id: 'nota', type: 'text', title: 'Compra', content: 'Pan', drawing: [], drawingPosition: 'below', drawingVisible: true, color: 'violet', pinned: true, reminderAt: null, archived: false, createdAt: '2026-11-10T06:30:00Z', updatedAt: '2026-11-10T06:30:00Z' }]
    window.localStorage.setItem(storageKey, JSON.stringify(state))
    render(<App />)
    const find = () => document.querySelector(selector)!
    fireEvent.touchStart(find(), { touches: [touch(500, 200)], changedTouches: [touch(500, 200)] })
    fireEvent.touchMove(find(), { touches: [touch(500, 260)], changedTouches: [touch(500, 260)] })
    fireEvent.touchEnd(find(), { touches: [], changedTouches: [touch(350, 265)] })
    expect(screen.getByRole('button', { name: 'Ir a Inicio' })).toHaveAttribute('aria-current', 'page')
    fireEvent.touchStart(find(), { touches: [touch(500, 200)], changedTouches: [touch(500, 200)] })
    fireEvent.touchEnd(find(), { touches: [], changedTouches: [touch(350, 205)] })
    expect(screen.getByRole('button', { name: 'Ir a Inicio' })).not.toHaveAttribute('aria-current')
  })

  it.each(['.clock-style-preview', '.clock-style-option input'])('cambia de página al deslizar desde el estilo del reloj (%s) sin elegir otro', async selector => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Reloj' }))
    const surface = document.querySelectorAll(selector)[1]
    fireEvent.touchStart(surface, { touches: [touch(500, 200)], changedTouches: [touch(500, 200)] })
    fireEvent.touchEnd(surface, { touches: [], changedTouches: [touch(350, 205)] })
    expect(screen.getByRole('button', { name: 'Ir a Tiempo' })).toHaveAttribute('aria-current', 'page')
    await act(() => new Promise(resolve => setTimeout(resolve, 5))) // El clic que sigue al gesto se ignora.
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Reloj' }))
    expect(screen.getByRole('radio', { name: 'Digital clásico' })).toBeChecked()
  })

  it.each([
    ['el campo de escribir', '.assistant-composer textarea'],
    ['una sugerencia', '.assistant-suggestions button'],
    ['Nuevo chat', '.assistant-new-chat'],
  ])('en el Asistente cambia de página al deslizar desde %s, salvo si hay texto a medias', (_name, selector) => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Asistente' }))
    const field = document.querySelector<HTMLTextAreaElement>('.assistant-composer textarea')!
    const swipe = (element: Element) => {
      fireEvent.touchStart(element, { touches: [touch(500, 200)], changedTouches: [touch(500, 200)] })
      fireEvent.touchEnd(element, { touches: [], changedTouches: [touch(350, 205)] })
    }
    act(() => field.focus())
    fireEvent.change(field, { target: { value: 'Crea una nota' } })
    swipe(field)
    expect(screen.getByRole('button', { name: 'Ir a Asistente' })).toHaveAttribute('aria-current', 'page')
    fireEvent.change(field, { target: { value: '' } })
    swipe(document.querySelector(selector)!)
    expect(screen.getByRole('button', { name: 'Ir a Calendario' })).toHaveAttribute('aria-current', 'page')
  })

  it('no cambia de página al mover un control deslizante ni una zona con scroll lateral', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Ajustes' }))
    const swipe = (element: Element) => {
      fireEvent.touchStart(element, { touches: [touch(500, 200)], changedTouches: [touch(500, 200)] })
      fireEvent.touchEnd(element, { touches: [], changedTouches: [touch(350, 205)] })
    }
    swipe(document.querySelector('input[type="range"]')!)
    swipe(document.querySelector('.toggle')!)
    const list = document.querySelector<HTMLElement>('.theme-grid, .settings-section')!
    list.style.overflowX = 'auto'
    Object.defineProperties(list, { scrollWidth: { configurable: true, value: 900 }, clientWidth: { configurable: true, value: 400 } })
    swipe(list)
    expect(screen.getByRole('heading', { name: 'Ajustes' })).toBeVisible()
    list.style.overflowX = ''
    swipe(list)
    expect(screen.getByRole('button', { name: 'Ir a Inicio' })).toHaveAttribute('aria-current', 'page')
  })

  it.each(['Nueva alarma', 'Nuevo'])('descarta lo creado con «%s» si se cierra sin cambiar nada', name => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Reloj' }))
    const rows = () => document.querySelectorAll('.alarm-row, .timer-row').length
    const before = rows()
    fireEvent.click(screen.getByRole('button', { name }))
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar configuración' }))
    expect(rows()).toBe(before)
    fireEvent.click(screen.getByRole('button', { name }))
    fireEvent.click(screen.getByRole('button', { name: 'Hecho' }))
    expect(rows()).toBe(before + 1)
    fireEvent.click(screen.getByRole('button', { name }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Nombre' }), { target: { value: 'Médico' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar configuración' }))
    expect(rows()).toBe(before + 2)
    // Reabrir una ya guardada y cerrarla con la X no la borra.
    fireEvent.click(screen.getByText('Médico').closest('button')!)
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar configuración' }))
    expect(rows()).toBe(before + 2)
  })

  it('pide un segundo toque para borrar una alarma', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Reloj' }))
    const rows = () => document.querySelectorAll('.alarm-row').length
    const before = rows()
    fireEvent.click(screen.getByRole('button', { name: 'Nueva alarma' }))
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }))
    expect(rows()).toBe(before + 1)
    fireEvent.blur(screen.getByRole('button', { name: 'Confirmar borrado: Eliminar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }))
    expect(rows()).toBe(before + 1)
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar borrado: Eliminar' }))
    expect(rows()).toBe(before)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('mantiene la navegación al arrastrar con el botón principal del ratón', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Calendario' }))
    const surface = screen.getByText('Tu agenda')
    fireEvent.pointerDown(surface, { pointerType: 'mouse', isPrimary: true, button: 0, pointerId: 1, clientX: 500, clientY: 200 })
    fireEvent.pointerUp(surface, { pointerType: 'mouse', isPrimary: true, button: 0, pointerId: 1, clientX: 350, clientY: 200 })
    expect(screen.getByText('Reloj', { selector: '.welcome' })).toBeVisible()
  })

  it.each(['blur', 'resize'] as const)('descarta la navegación si ocurre %s durante el gesto', event => {
    render(<App />)
    const surface = screen.getByText(/^Buen[oa]s (días|tardes|noches), Pablo$/)
    fireEvent.touchStart(surface, { touches: [touch(500, 200)], changedTouches: [touch(500, 200)] })
    fireEvent(window, new Event(event))
    fireEvent.touchEnd(surface, { touches: [], changedTouches: [touch(350, 200)] })
    expect(screen.getByText(/^Buen[oa]s (días|tardes|noches), Pablo$/)).toBeVisible()
  })

  it.each([
    { delta: -150, destination: 'Ir a Inicio' },
    { delta: 150, destination: 'Ir a Galería' },
  ])('permite deslizar desde las tarjetas de Ajustes hacia $destination', ({ delta, destination }) => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Ajustes' }))
    const surface = screen.getByRole('heading', { name: 'Apariencia' })
    fireEvent.touchStart(surface, { touches: [touch(500, 200)], changedTouches: [touch(500, 200)] })
    fireEvent.touchEnd(surface, { touches: [], changedTouches: [touch(500 + delta, 205)] })
    expect(screen.getByRole('button', { name: destination })).toHaveAttribute('aria-current', 'page')
  })

  it('respeta los controles de Ajustes y su scroll vertical', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Ajustes' }))
    const control = screen.getByRole('switch', { name: /Rotación automática/ })
    const checked = control.getAttribute('aria-checked')
    fireEvent.touchStart(control, { touches: [touch(500, 200)], changedTouches: [touch(500, 200)] })
    fireEvent.touchEnd(control, { touches: [], changedTouches: [touch(350, 205)] })
    // Deslizar desde la fila cambia de página, pero no acciona el interruptor.
    expect(screen.getByRole('button', { name: 'Ir a Inicio' })).toHaveAttribute('aria-current', 'page')
    await act(() => new Promise(resolve => setTimeout(resolve, 5)))
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Ajustes' }))
    expect(screen.getByRole('switch', { name: /Rotación automática/ })).toHaveAttribute('aria-checked', checked)
    const heading = screen.getByRole('heading', { name: 'Sonido' })
    fireEvent.touchStart(heading, { touches: [touch(500, 200)], changedTouches: [touch(500, 200)] })
    fireEvent.touchMove(heading, { touches: [touch(500, 250)], changedTouches: [touch(500, 250)] })
    fireEvent.touchEnd(heading, { touches: [], changedTouches: [touch(350, 255)] })
    expect(screen.getByRole('heading', { name: 'Ajustes' })).toBeVisible()
  })

  it.each(['done', 'escape'])('permite salir del editor ampliado de notas con %s', exit => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Notas' }))
    fireEvent.click(screen.getByRole('button', { name: 'Nueva nota' }))
    fireEvent.click(screen.getByRole('button', { name: /^Texto/ }))
    const editor = screen.getByRole('textbox', { name: 'Contenido de la nota' })
    const shell = document.querySelector('.tablet-shell')!
    fireEvent.change(editor, { target: { value: 'Texto que se conserva al terminar la edición.' } })
    act(() => editor.focus())
    expect(shell).toHaveClass('is-notes-keyboard-open')
    if (exit === 'done') fireEvent.click(screen.getByRole('button', { name: 'Terminar edición' }))
    else fireEvent.keyDown(editor, { key: 'Escape' })
    expect(shell).not.toHaveClass('is-notes-keyboard-open')
    expect(editor).not.toHaveFocus()
    expect(editor).toHaveValue('Texto que se conserva al terminar la edición.')
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Inicio' }))
    expect(screen.getByText(/^Buen[oa]s (días|tardes|noches), Pablo$/)).toBeVisible()
    expect(loadDashboardState().notes.some(note => note.content === 'Texto que se conserva al terminar la edición.')).toBe(true)
  })
})

describe('ampliación del editor de dibujo', () => {
  function openDrawing() {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Notas' }))
    fireEvent.click(screen.getByRole('button', { name: 'Nueva nota' }))
    fireEvent.click(screen.getByRole('button', { name: /^Dibujo/ }))
    return screen.getByRole('img', { name: 'Lienzo de dibujo de la nota' })
  }

  it('amplía y reduce conservando el lienzo, los trazos y la herramienta elegida', () => {
    const canvas = openDrawing()
    Object.defineProperties(canvas, {
      setPointerCapture: { value: vi.fn() },
      hasPointerCapture: { value: vi.fn(() => false) },
      releasePointerCapture: { value: vi.fn() },
    })
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 1000, height: 600, right: 1000, bottom: 600, x: 0, y: 0, toJSON: () => ({}) })
    const ink = screen.getByRole('button', { name: 'Color #7fa2ff' })
    fireEvent.click(ink)
    fireEvent.change(screen.getByRole('combobox', { name: 'Grosor' }), { target: { value: '12' } })
    fireEvent.pointerDown(canvas, { pointerId: 21, button: 0, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(canvas, { pointerId: 21, clientX: 300, clientY: 200 })
    fireEvent.pointerUp(canvas, { pointerId: 21, clientX: 300, clientY: 200 })
    const savedDrawing = loadDashboardState().notes.find(note => note.type === 'drawing')!.drawing
    expect(savedDrawing).toEqual([{ color: '#7fa2ff', width: 12, points: [{ x: 100, y: 100 }, { x: 300, y: 200 }] }])
    fireEvent.click(screen.getByRole('button', { name: 'Ampliar editor de dibujo' }))
    expect(screen.getByRole('button', { name: 'Reducir editor de dibujo' })).toHaveAttribute('aria-pressed', 'true')
    expect(document.querySelector('.notes-page')).toHaveClass('is-drawing-expanded')
    expect(screen.getByRole('img', { name: 'Lienzo de dibujo de la nota' })).toBe(canvas)
    expect(ink).toHaveClass('is-active')
    expect(screen.getByRole('combobox', { name: 'Grosor' })).toHaveValue('12')
    fireEvent.click(screen.getByRole('button', { name: 'Reducir editor de dibujo' }))
    expect(document.querySelector('.notes-page')).not.toHaveClass('is-drawing-expanded')
    expect(canvas.querySelector('path')).toHaveAttribute('d', 'M 100 100 L 300 200')
    expect(loadDashboardState().notes.find(note => note.type === 'drawing')!.drawing).toEqual(savedDrawing)
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(canvas.querySelector('path')).not.toBeInTheDocument()
    expect(loadDashboardState().notes.find(note => note.type === 'drawing')!.drawing).toEqual([])
  })

  it('protege la vista ampliada frente a navegación accidental y permite salir con Escape', () => {
    openDrawing()
    fireEvent.click(screen.getByRole('button', { name: 'Ampliar editor de dibujo' }))
    const page = document.querySelector('.notes-page')!
    fireEvent.touchStart(page, { touches: [touch(500, 200)], changedTouches: [touch(500, 200)] })
    fireEvent.touchEnd(page, { touches: [], changedTouches: [touch(350, 200)] })
    expect(screen.getByRole('button', { name: 'Ir a Notas' })).toHaveAttribute('aria-current', 'page')
    fireEvent.keyDown(screen.getByRole('button', { name: 'Reducir editor de dibujo' }), { key: 'Escape' })
    expect(page).not.toHaveClass('is-drawing-expanded')
    expect(screen.getByRole('button', { name: 'Ampliar editor de dibujo' })).toHaveAttribute('aria-pressed', 'false')
  })
})

describe('edición táctil de widgets', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    const state = loadDashboardState()
    state.widgets = state.widgets.map(widget => ({ ...widget, visible: widget.id === 'clock', layouts: {
      landscape: { x: 0, y: 0, width: 1, height: 1 },
      portrait: { x: 0, y: 0, width: 1, height: 1 },
    } }))
    window.localStorage.setItem(storageKey, JSON.stringify(state))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  function editClock() {
    render(<App />)
    const widget = document.querySelector<HTMLElement>('[data-widget-id="clock"]')!
    const grid = document.querySelector<HTMLElement>('.dashboard-grid')!
    vi.spyOn(grid, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}) })
    vi.spyOn(widget, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 200, height: 200, right: 200, bottom: 200, x: 0, y: 0, toJSON: () => ({}) })
    fireEvent.pointerDown(widget, { button: 0, isPrimary: true, pointerType: 'touch', pointerId: 1, clientX: 80, clientY: 80 })
    act(() => vi.advanceTimersByTime(1000))
    fireEvent.pointerUp(widget, { pointerId: 1, clientX: 80, clientY: 80 })
    expect(screen.getByRole('button', { name: 'Listo' })).toBeVisible()
    return widget
  }

  function savedLayout() {
    return loadDashboardState().widgets.find(widget => widget.id === 'clock')!.layouts.landscape
  }

  it.each(['pointerCancel', 'lostPointerCapture'] as const)('descarta el arrastre ante %s', event => {
    const widget = editClock()
    fireEvent.pointerDown(widget, { button: 0, isPrimary: true, pointerType: 'touch', pointerId: 2, clientX: 80, clientY: 80 })
    fireEvent.pointerMove(widget, { pointerId: 2, clientX: 310, clientY: 80 })
    fireEvent[event](widget, { pointerId: 2, clientX: 310, clientY: 80 })
    expect(widget).not.toHaveClass('is-dragging')
    expect(savedLayout()).toEqual({ x: 0, y: 0, width: 1, height: 1 })
  })

  it.each(['pointerCancel', 'lostPointerCapture'] as const)('descarta el redimensionado ante %s', event => {
    const widget = editClock()
    const handle = screen.getByRole('button', { name: 'Ajustar borde derecho de Reloj' })
    fireEvent.pointerDown(handle, { button: 0, isPrimary: true, pointerType: 'touch', pointerId: 2, clientX: 200, clientY: 100 })
    fireEvent.pointerMove(handle, { pointerId: 2, clientX: 430, clientY: 100 })
    expect(widget).toHaveAttribute('data-widget-size', '2x1')
    fireEvent[event](handle, { pointerId: 2, clientX: 430, clientY: 100 })
    expect(widget).toHaveAttribute('data-widget-size', '1x1')
    expect(savedLayout()).toEqual({ x: 0, y: 0, width: 1, height: 1 })
  })

  it('guarda el arrastre y el tamaño cuando se suelta el control normalmente', () => {
    const widget = editClock()
    fireEvent.pointerDown(widget, { button: 0, isPrimary: true, pointerType: 'touch', pointerId: 2, clientX: 80, clientY: 80 })
    fireEvent.pointerMove(widget, { pointerId: 2, clientX: 310, clientY: 80 })
    fireEvent.pointerUp(widget, { pointerId: 2, clientX: 310, clientY: 80 })
    expect(savedLayout()).toEqual({ x: 1, y: 0, width: 1, height: 1 })
    const handle = screen.getByRole('button', { name: 'Ajustar borde derecho de Reloj' })
    fireEvent.pointerDown(handle, { button: 0, isPrimary: true, pointerType: 'touch', pointerId: 3, clientX: 400, clientY: 100 })
    fireEvent.pointerMove(handle, { pointerId: 3, clientX: 630, clientY: 100 })
    fireEvent.pointerUp(handle, { pointerId: 3, clientX: 630, clientY: 100 })
    expect(savedLayout()).toEqual({ x: 1, y: 0, width: 2, height: 1 })
  })

  it.each(['blur', 'resize'] as const)('descarta la previsualización ante %s de la ventana', event => {
    const widget = editClock()
    fireEvent.pointerDown(widget, { button: 0, isPrimary: true, pointerType: 'touch', pointerId: 2, clientX: 80, clientY: 80 })
    fireEvent.pointerMove(widget, { pointerId: 2, clientX: 310, clientY: 80 })
    fireEvent(window, new Event(event))
    fireEvent.pointerUp(widget, { pointerId: 2, clientX: 310, clientY: 80 })
    expect(widget).not.toHaveClass('is-dragging')
    expect(savedLayout()).toEqual({ x: 0, y: 0, width: 1, height: 1 })
  })

  it('cancela la pulsación larga cuando el dedo se desplaza', () => {
    render(<App />)
    const widget = document.querySelector('[data-widget-id="clock"]')!
    fireEvent.pointerDown(widget, { button: 0, isPrimary: true, pointerType: 'touch', pointerId: 1, clientX: 80, clientY: 80 })
    fireEvent.pointerMove(widget, { pointerId: 1, clientX: 80, clientY: 110 })
    act(() => vi.advanceTimersByTime(1000))
    expect(screen.queryByRole('button', { name: 'Listo' })).not.toBeInTheDocument()
    expect(widget).not.toHaveClass('is-holding')
  })

  it('traduce los controles de edición al inglés', async () => {
    const state = loadDashboardState()
    state.preferences.language = 'en'
    window.localStorage.setItem(storageKey, JSON.stringify(state))
    render(<App />)
    await act(async () => {})
    const widget = document.querySelector('[data-widget-id="clock"]')!
    fireEvent.pointerDown(widget, { button: 0, isPrimary: true, pointerType: 'touch', pointerId: 1, clientX: 80, clientY: 80 })
    act(() => vi.advanceTimersByTime(1000))
    expect(screen.getByRole('button', { name: 'Done' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Resize right edge of Clock' })).toBeVisible()
  })
})
