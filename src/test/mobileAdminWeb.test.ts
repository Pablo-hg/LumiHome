import { fireEvent, waitFor, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { calendarEventTiming } from '../../public/mobile/calendarTiming.js'

describe('administración móvil', () => {
  const originalFetch = window.fetch
  const originalWebSocket = window.WebSocket

  afterEach(() => {
    vi.useRealTimers()
    Object.defineProperty(window, 'fetch', { configurable: true, value: originalFetch })
    Object.defineProperty(window, 'WebSocket', { configurable: true, value: originalWebSocket })
    window.localStorage.clear()
    window.history.replaceState({}, '', '/')
  })

  async function openMobilePanel() {
    document.open()
    document.write(readFileSync(resolve(process.cwd(), 'public/mobile/index.html'), 'utf8'))
    document.close()
    window.localStorage.setItem('pablo-tablet.mobile-token.v1', 'test-credential')
    Object.defineProperty(window, 'fetch', { configurable: true, value: vi.fn(async () => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ state: { preferences: {} }, device: { name: 'Test phone' } }) })) })
    Object.defineProperty(window, 'WebSocket', { configurable: true, value: class { addEventListener() {} close() {} } })
    Object.assign(window, { calendarEventTiming })
    window.eval(readFileSync(resolve(process.cwd(), 'public/mobile/app.js'), 'utf8').replace("import { calendarEventTiming } from './calendarTiming.js'", ''))
    const view = within(document.body)
    await waitFor(() => expect(view.getByRole('heading', { name: 'Tu panel' })).toBeInTheDocument())
    return view
  }

  it('ofrece instrucciones de acceso directo cuando el navegador no permite instalar automáticamente', async () => {
    const view = await openMobilePanel()
    fireEvent.click(view.getByRole('button', { name: 'Añadir a pantalla de inicio' }))
    expect(document.querySelector('#install-help')).not.toHaveClass('hidden')
    expect(document.querySelector('#install-help')).toHaveTextContent(/menú del navegador|Compartir/)
    expect(document.querySelector('#install-help')).not.toHaveTextContent(/Chrome|Brave/)
  })

  it('solo invoca el diálogo de instalación tras pulsar el botón y permite cancelar', async () => {
    const view = await openMobilePanel()
    const prompt = vi.fn().mockResolvedValue(undefined)
    const event = new Event('beforeinstallprompt', { cancelable: true })
    Object.assign(event, { prompt, userChoice: Promise.resolve({ outcome: 'dismissed' }) })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    expect(prompt).not.toHaveBeenCalled()
    fireEvent.click(view.getByRole('button', { name: 'Instalar Pablo Tablet' }))
    await waitFor(() => expect(prompt).toHaveBeenCalledOnce())
    expect(document.querySelector('#install-card')).not.toHaveClass('hidden')
    window.dispatchEvent(new Event('appinstalled'))
    expect(document.querySelector('#install-card')).toHaveClass('hidden')
  })

  it('solicita acceso solo con el nombre elegido y los datos automáticos del navegador', async () => {
    document.open()
    document.write(readFileSync(resolve(process.cwd(), 'public/mobile/index.html'), 'utf8'))
    document.close()
    window.history.replaceState({}, '', '/?pair=temporary-token')
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => ({ ok: false, json: async () => ({ error: 'Solicitud de prueba' }) }))
    Object.defineProperty(window, 'fetch', { configurable: true, value: fetchMock })
    Object.assign(window, { calendarEventTiming })
    window.eval(readFileSync(resolve(process.cwd(), 'public/mobile/app.js'), 'utf8').replace("import { calendarEventTiming } from './calendarTiming.js'", ''))
    const view = within(document.body)
    expect(view.getByLabelText('Nombre del dispositivo')).toHaveValue('')
    expect(document.querySelector('#install-card')).toHaveClass('hidden')
    fireEvent.change(view.getByLabelText('Nombre del dispositivo'), { target: { value: 'Móvil de Pablo' } })
    expect(view.getAllByRole('textbox')).toHaveLength(1)
    fireEvent.click(view.getByRole('button', { name: 'Solicitar autorización' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ pairingToken: 'temporary-token', deviceName: 'Móvil de Pablo', userAgent: navigator.userAgent })
  })

  it('aplica en la administración móvil el idioma elegido en la tablet', async () => {
    const html = readFileSync(resolve(process.cwd(), 'public/mobile/index.html'), 'utf8')
    const script = readFileSync(resolve(process.cwd(), 'public/mobile/app.js'), 'utf8')
    document.open()
    document.write(html)
    document.close()
    const view = within(document.body)
    window.localStorage.setItem('pablo-tablet.mobile-token.v1', 'english-credential')

    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({ state: { preferences: { language: 'en' } }, device: { name: 'Test phone' } }),
    }))
    class WebSocketStub {
      addEventListener() {}
      close() {}
    }
    Object.defineProperty(window, 'fetch', { configurable: true, value: fetchMock })
    Object.defineProperty(window, 'WebSocket', { configurable: true, value: WebSocketStub })

    Object.assign(window, { calendarEventTiming })
    window.eval(script.replace("import { calendarEventTiming } from './calendarTiming.js'", ''))

    await waitFor(() => expect(view.getByRole('button', { name: 'Settings' })).toBeInTheDocument())
    expect(view.getByRole('heading', { name: 'Your dashboard' })).toBeInTheDocument()
    expect(view.getByText('Sync active')).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')
  })

  it('edita y guarda los ajustes nocturnos de la tablet', async () => {
    const html = readFileSync(resolve(process.cwd(), 'public/mobile/index.html'), 'utf8')
    const script = readFileSync(resolve(process.cwd(), 'public/mobile/app.js'), 'utf8')
    document.open()
    document.write(html)
    document.close()
    const view = within(document.body)
    window.localStorage.setItem('pablo-tablet.mobile-token.v1', 'credencial-prueba')

    let savedState: Record<string, unknown> | null = null
    const dashboard = {
      calendarEvents: [
        { id: 'terminado', type: 'event', recurrence: 'none', completed: false, title: 'Evento terminado', date: '2020-01-01', endDate: '2020-01-03', startTime: '09:00', endTime: '10:00', allDay: false },
        { id: 'futuro', type: 'event', recurrence: 'none', completed: false, title: 'Evento futuro', date: '2099-01-01', endDate: '2099-01-01', startTime: '09:00', endTime: '10:00', allDay: false },
      ],
      preferences: {
        enabledPageIds: ['dashboard'],
        nightModeEnabled: true,
        nightModeStart: '22:30',
        nightModeEnd: '07:00',
        nightBrightness: 5,
        nightAlarmVolume: 30,
        nightMediaVolume: 12,
      },
    }
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'PUT') savedState = JSON.parse(String(init.body)).state
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => init?.method === 'PUT' ? { updatedAt: Date.now() } : { state: dashboard, device: { name: 'Móvil de prueba' } },
      }
    })
    class WebSocketStub {
      addEventListener() {}
      close() {}
    }
    Object.defineProperty(window, 'fetch', { configurable: true, value: fetchMock })
    Object.defineProperty(window, 'WebSocket', { configurable: true, value: WebSocketStub })

    Object.assign(window, { calendarEventTiming })
    window.eval(script.replace("import { calendarEventTiming } from './calendarTiming.js'", ''))
    await waitFor(() => expect(view.getByRole('button', { name: 'Ajustes' })).toBeInTheDocument())
    fireEvent.click(view.getByRole('button', { name: 'Ajustes' }))

    fireEvent.change(view.getByLabelText('Desde'), { target: { value: '21:45' } })
    fireEvent.change(view.getByLabelText('Hasta'), { target: { value: '06:30' } })
    const form = view.getByRole('button', { name: 'Guardar en la tablet' }).closest('form')!
    const brightness = form.elements.namedItem('nightBrightness') as HTMLInputElement
    brightness.value = '3'
    fireEvent.input(brightness)
    fireEvent.submit(form)

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/state', expect.objectContaining({ method: 'PUT' })))
    expect(savedState).not.toBeNull()
    expect((savedState as unknown as typeof dashboard).preferences).toMatchObject({ nightModeStart: '21:45', nightModeEnd: '06:30', nightBrightness: 3, nightAlarmVolume: 30, nightMediaVolume: 12 })

    fireEvent.click(view.getByRole('button', { name: 'Calendario' }))
    const endedEvent = view.getByText('Evento terminado').closest('article')!
    const futureEvent = view.getByText('Evento futuro').closest('article')!
    expect(within(endedEvent).getByText('3 días · Finalizado')).toBeInTheDocument()
    expect(within(endedEvent).getByRole('button', { name: 'Editar evento' })).toBeInTheDocument()
    expect(within(futureEvent).getByText('1 h · Próximo')).toBeInTheDocument()
    expect(within(futureEvent).getByRole('button', { name: 'Editar evento' })).toBeInTheDocument()
  })

  it('permite editar todos los campos de un evento local y protege los externos', async () => {
    const html = readFileSync(resolve(process.cwd(), 'public/mobile/index.html'), 'utf8')
    const script = readFileSync(resolve(process.cwd(), 'public/mobile/app.js'), 'utf8')
    document.open()
    document.write(html)
    document.close()
    window.localStorage.setItem('pablo-tablet.mobile-token.v1', 'calendar-test')
    const local = { id: 'local', source: 'local', title: 'Reunión', type: 'event', date: '2099-01-01', endDate: '2099-01-01', startTime: '09:00', endTime: '10:00', recurrence: 'none', timeZone: 'Europe/Madrid', reminders: [] }
    const external = { ...local, id: 'google', source: 'google', title: 'Importado', syncStatus: 'synced' }
    const state = { preferences: {}, calendarEvents: [local, external] }
    let saved: typeof state | undefined
    let revision: number | undefined
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        const body = JSON.parse(String(init.body))
        saved = body.state
        revision = body.expectedUpdatedAt
      }
      return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => init?.method === 'PUT' ? { updatedAt: 43 } : { state, updatedAt: 42, timeZone: 'Europe/Madrid', device: { name: 'Móvil de prueba' } } }
    })
    Object.defineProperty(window, 'fetch', { configurable: true, value: fetchMock })
    Object.defineProperty(window, 'WebSocket', { configurable: true, value: class { addEventListener() {} close() {} } })
    Object.assign(window, { calendarEventTiming })
    window.eval(script.replace("import { calendarEventTiming } from './calendarTiming.js'", ''))
    const view = within(document.body)
    await waitFor(() => expect(view.getByRole('heading', { name: 'Tu panel' })).toBeInTheDocument())
    fireEvent.click(view.getByRole('button', { name: 'Calendario' }))
    const imported = view.getByText('Importado').closest('article')!
    expect(within(imported).queryByRole('button', { name: 'Editar evento' })).toBeNull()
    expect(within(imported).queryByRole('button', { name: 'Eliminar' })).toBeNull()
    fireEvent.click(within(view.getByText('Reunión').closest('article')!).getByRole('button', { name: 'Editar evento' }))
    const form = within(document.querySelector('#calendar-form') as HTMLElement)
    fireEvent.change(form.getByLabelText('Título'), { target: { value: 'Reunión editada' } })
    fireEvent.change(form.getByLabelText('Fecha de fin'), { target: { value: '2099-01-02' } })
    fireEvent.change(form.getByLabelText('Hora de fin'), { target: { value: '11:30' } })
    fireEvent.change(form.getByLabelText('Repetición'), { target: { value: 'weekly' } })
    fireEvent.click(form.getByRole('button', { name: /Añadir aviso/ }))
    fireEvent.change(form.getByLabelText('Hora del aviso'), { target: { value: '08:30' } })
    const reminder = () => [form.getByLabelText('Fecha del aviso'), form.getByLabelText('Hora del aviso')].map((input) => (input as HTMLInputElement).value)
    const move = (name: string, value: string) => fireEvent.change(document.querySelector(`#calendar-form [name="${name}"]`)!, { target: { value } })
    move('startTime', '00:15')
    expect(reminder()).toEqual(['2098-12-31', '23:45'])
    move('date', '2098-12-30')
    expect(reminder()).toEqual(['2098-12-29', '23:45'])
    move('date', '2099-01-01')
    move('startTime', '09:00')
    fireEvent.submit(document.querySelector('#calendar-form')!)
    await waitFor(() => expect(saved).toBeDefined())
    expect(revision).toBe(42)
    expect(saved!.calendarEvents[0]).toMatchObject({ title: 'Reunión editada', endDate: '2099-01-02', endTime: '11:30', recurrence: 'weekly', timeZone: 'Europe/Madrid', reminders: [{ date: '2099-01-01', time: '08:30' }] })
    expect(saved!.calendarEvents[1]).toEqual(external)
    await waitFor(() => expect(view.getByRole('button', { name: 'Añadir al calendario' })).toBeInTheDocument())
    const newForm = within(document.querySelector('#calendar-form') as HTMLElement)
    fireEvent.change(newForm.getByLabelText('Título'), { target: { value: 'Día completo' } })
    const endTime = newForm.getByLabelText('Hora de fin') as HTMLInputElement
    fireEvent.change(endTime, { target: { value: '' } })
    fireEvent.click(newForm.getByLabelText('Todo el día'))
    expect(endTime.required).toBe(false)
    fireEvent.submit(document.querySelector('#calendar-form')!)
    await waitFor(() => expect(saved!.calendarEvents).toHaveLength(3))
    expect(saved!.calendarEvents[2]).toMatchObject({ title: 'Día completo', allDay: true, endTime: '10:00' })
  })

  it('guarda un comentario en la cola de la tablet sin exponer credenciales de GitHub', async () => {
    const html = readFileSync(resolve(process.cwd(), 'public/mobile/index.html'), 'utf8')
    const script = readFileSync(resolve(process.cwd(), 'public/mobile/app.js'), 'utf8')
    document.open()
    document.write(html)
    document.close()
    const view = within(document.body)
    window.localStorage.setItem('pablo-tablet.mobile-token.v1', 'credencial-prueba')

    let submitted: Record<string, unknown> | null = null
    let trackedStatus: string | null = null
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input)
      let body: Record<string, unknown>
      if (path === '/api/feedback' && init?.method === 'POST') {
        submitted = JSON.parse(String(init.body))
        body = { report: { id: 'feedback-1', ...submitted, appVersion: '0.1.0', tabletModel: 'Teclast T65', createdAt: Date.now(), status: 'pending', attempts: 0, lastError: null, githubIssueNumber: null, githubIssueUrl: null, markdown: '# Reporte' } }
      } else if (path === '/api/feedback/feedback-1/refresh' && init?.method === 'POST') {
        body = { report: { id: 'feedback-1', type: 'error', title: 'El reloj no suena', area: 'Inicio', createdAt: Date.now(), status: trackedStatus, githubIssueNumber: 12, lastError: null } }
      } else if (path === '/api/feedback') {
        body = { reports: trackedStatus ? [{ id: 'feedback-1', type: 'error', title: 'El reloj no suena', area: 'Inicio', createdAt: Date.now(), status: trackedStatus, githubIssueNumber: 12, lastError: null }] : [] }
      } else {
        body = { state: { preferences: {} }, device: { name: 'Móvil de prueba' } }
      }
      return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => body }
    })
    class WebSocketStub {
      addEventListener() {}
      close() {}
    }
    Object.defineProperty(window, 'fetch', { configurable: true, value: fetchMock })
    Object.defineProperty(window, 'WebSocket', { configurable: true, value: WebSocketStub })

    Object.assign(window, { calendarEventTiming })
    window.eval(script.replace("import { calendarEventTiming } from './calendarTiming.js'", ''))
    await waitFor(() => expect(view.getByRole('button', { name: 'Comentarios' })).toBeInTheDocument())
    fireEvent.click(view.getByRole('button', { name: 'Comentarios' }))
    await waitFor(() => expect(view.getByRole('button', { name: 'Enviar comentario' })).toBeInTheDocument())

    fireEvent.change(view.getByLabelText('Título'), { target: { value: 'Sin conexión con la tablet' } })
    fireEvent.change(view.getByLabelText('Descripción'), { target: { value: 'El móvil pierde la conexión cada pocos segundos.' } })
    fireEvent.click(view.getByText(/He revisado el texto/))
    fireEvent.submit(view.getByRole('button', { name: 'Enviar comentario' }).closest('form')!)

    await waitFor(() => expect(submitted).not.toBeNull())
    expect(submitted).toMatchObject({ type: 'error', priority: 'normal', title: 'Sin conexión con la tablet', description: 'El móvil pierde la conexión cada pocos segundos.', area: 'Inicio', privacyAccepted: true })
    const feedbackRequest = fetchMock.mock.calls.find(([input, init]) => String(input) === '/api/feedback' && init?.method === 'POST')
    expect(new Headers(feedbackRequest?.[1]?.headers).get('Content-Type')).toBe('application/json; charset=utf-8')
    expect(view.getByText('Guardado en la tablet; todavía no se ha enviado.', { selector: '.delivery-message' })).toBeInTheDocument()
    expect(view.queryByLabelText(/Pasos para reproducir/)).not.toBeInTheDocument()
    expect(view.queryByLabelText('Resultado obtenido')).not.toBeInTheDocument()
    expect(view.queryByLabelText('Resultado esperado')).not.toBeInTheDocument()
    expect(view.queryByRole('button', { name: 'Descargar .md' })).not.toBeInTheDocument()
    expect(view.queryByRole('button', { name: 'Copiar Markdown' })).not.toBeInTheDocument()
    expect(view.queryByText('Enviado', { selector: '.feedback-progress .current' })).not.toBeInTheDocument()
    expect(JSON.stringify(submitted)).not.toMatch(/github.*token|ghp_/i)

    trackedStatus = 'sent'
    fireEvent.click(view.getByRole('button', { name: 'Comentarios' }))
    await waitFor(() => expect(view.getByRole('button', { name: 'Actualizar estado' })).toBeInTheDocument())

    trackedStatus = 'implemented'
    fireEvent.click(view.getByRole('button', { name: 'Actualizar estado' }))
    await waitFor(() => expect(view.getByText('Implementado', { selector: '.feedback-status' })).toBeInTheDocument())
    expect(view.getByText('Implementado', { selector: '.feedback-progress .current' })).toBeInTheDocument()
    expect(document.querySelector('#toast')).toHaveTextContent('Se ha cambiado el estado de tu comentario a «Implementado».')
  })

  it('mantiene vivo el WebSocket y oculta reconexiones breves', async () => {
    const html = readFileSync(resolve(process.cwd(), 'public/mobile/index.html'), 'utf8')
    const script = readFileSync(resolve(process.cwd(), 'public/mobile/app.js'), 'utf8')
    document.open()
    document.write(html)
    document.close()
    const view = within(document.body)
    window.localStorage.setItem('pablo-tablet.mobile-token.v1', 'credencial-prueba')

    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({ state: { preferences: {} }, device: { name: 'Móvil de prueba' } }),
    }))
    const sockets: WebSocketStub[] = []
    class WebSocketStub {
      static OPEN = 1
      readyState = 0
      send = vi.fn()
      private handlers = new Map<string, Array<(event: { data?: string }) => void>>()

      constructor() { sockets.push(this) }
      addEventListener(type: string, handler: (event: { data?: string }) => void) {
        this.handlers.set(type, [...(this.handlers.get(type) ?? []), handler])
      }
      emit(type: string, event: { data?: string } = {}) {
        this.handlers.get(type)?.forEach((handler) => handler(event))
      }
      close() {
        this.readyState = 3
        this.emit('close')
      }
    }
    Object.defineProperty(window, 'fetch', { configurable: true, value: fetchMock })
    Object.defineProperty(window, 'WebSocket', { configurable: true, value: WebSocketStub })

    Object.assign(window, { calendarEventTiming })
    window.eval(script.replace("import { calendarEventTiming } from './calendarTiming.js'", ''))
    await waitFor(() => expect(sockets).toHaveLength(1))

    vi.useFakeTimers()
    sockets[0].readyState = WebSocketStub.OPEN
    sockets[0].emit('open')
    vi.advanceTimersByTime(8000)
    expect(sockets[0].send).toHaveBeenCalledWith('ping')
    sockets[0].emit('message', { data: '{"type":"pong"}' })

    sockets[0].close()
    vi.advanceTimersByTime(1800)
    expect(sockets).toHaveLength(2)
    sockets[1].readyState = WebSocketStub.OPEN
    sockets[1].emit('open')
    vi.advanceTimersByTime(6000)

    expect(view.getByText('Sin conexión con la tablet. La edición está bloqueada hasta reconectar.')).toHaveClass('hidden')
    expect(view.getByText('Sincronización activa')).toBeInTheDocument()
  })

  it('elimina la credencial y pide volver a vincular tras una revocación por WebSocket', async () => {
    const html = readFileSync(resolve(process.cwd(), 'public/mobile/index.html'), 'utf8')
    const script = readFileSync(resolve(process.cwd(), 'public/mobile/app.js'), 'utf8')
    document.open()
    document.write(html)
    document.close()
    const view = within(document.body)
    window.localStorage.setItem('pablo-tablet.mobile-token.v1', 'credencial-revocada')

    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({ state: { preferences: {} }, device: { name: 'Móvil revocado' } }),
    }))
    const sockets: WebSocketStub[] = []
    class WebSocketStub {
      readyState = 1
      private handlers = new Map<string, Array<(event: { data?: string }) => void>>()

      constructor() { sockets.push(this) }
      addEventListener(type: string, handler: (event: { data?: string }) => void) {
        this.handlers.set(type, [...(this.handlers.get(type) ?? []), handler])
      }
      emit(type: string, event: { data?: string } = {}) {
        this.handlers.get(type)?.forEach((handler) => handler(event))
      }
      close() {
        this.readyState = 3
        this.emit('close')
      }
    }
    Object.defineProperty(window, 'fetch', { configurable: true, value: fetchMock })
    Object.defineProperty(window, 'WebSocket', { configurable: true, value: WebSocketStub })

    Object.assign(window, { calendarEventTiming })
    window.eval(script.replace("import { calendarEventTiming } from './calendarTiming.js'", ''))
    await waitFor(() => expect(sockets).toHaveLength(1))

    vi.useFakeTimers()
    sockets[0].emit('message', { data: '{"type":"authorization-revoked"}' })
    vi.advanceTimersByTime(2_000)

    expect(window.localStorage.getItem('pablo-tablet.mobile-token.v1')).toBeNull()
    expect(view.getByText(/el acceso de este móvil se ha revocado desde la tablet/i)).toBeInTheDocument()
    expect(view.getByText('No autorizado')).toBeInTheDocument()
    expect(sockets).toHaveLength(1)
  })
})
