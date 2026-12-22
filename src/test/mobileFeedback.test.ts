import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fireEvent, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

type Report = Record<string, unknown>

const report = (overrides: Report = {}): Report => ({
  id: 'r1', type: 'improvement', title: 'Letra más grande', area: 'Notas', createdAt: Date.now(),
  status: 'sent', lastError: null, githubIssueNumber: 12, githubIssueUrl: 'https://github.com/Pablo-hg/Pablo-Tablet/issues/12', ...overrides,
})

async function openFeedback(initial: Report[], relay: Partial<{ create: () => Promise<Report>; refresh: (id: string) => Report }> = {}) {
  document.open()
  document.write(readFileSync(resolve(process.cwd(), 'public/mobile/index.html'), 'utf8'))
  document.close()
  window.localStorage.setItem('pablo-tablet.mobile-token.v1', 'credencial-prueba')
  const reports = [...initial]
  const calls: string[] = []
  const socket: Record<string, (event: { data: string }) => void> = {}
  Object.defineProperty(window, 'fetch', { configurable: true, value: vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    calls.push(`${init?.method ?? 'GET'} ${path}`)
    let body: Report = { state: { preferences: {} }, device: { name: 'PC' } }
    const refreshed = /^\/api\/feedback\/([^/]+)\/refresh$/.exec(path)
    if (refreshed) body = { report: relay.refresh!(refreshed[1]) }
    else if (path === '/api/feedback') body = init?.method === 'POST' ? { report: await relay.create!() } : { reports }
    return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => body }
  }) })
  Object.defineProperty(window, 'WebSocket', { configurable: true, value: class {
    addEventListener(type: string, listener: (event: { data: string }) => void) { socket[type] = listener }
    close() {}
    send() {}
  } })
  Object.assign(window, { calendarEventTiming: () => 'upcoming' })
  window.eval(readFileSync(resolve(process.cwd(), 'public/mobile/app.js'), 'utf8').replace("import { calendarEventTiming } from './calendarTiming.js'", ''))
  const view = within(document.body)
  await waitFor(() => expect(calls).toContain('GET /api/state'))
  fireEvent.click(view.getByRole('button', { name: 'Comentarios' }))
  await waitFor(() => expect(calls).toContain('GET /api/feedback'))
  return { view, calls, socket }
}

describe('notas desde otro dispositivo', () => {
  it('conserva la nota a medio escribir y vacía el formulario al guardarla', async () => {
    const { view, calls, socket } = await openFeedback([])
    fireEvent.click(view.getByRole('button', { name: 'Notas' }))
    const content = await waitFor(() => view.getByLabelText('Contenido') as HTMLTextAreaElement)
    fireEvent.input(view.getByLabelText('Título'), { target: { value: 'Compra' } })
    fireEvent.input(content, { target: { value: 'Pan y le' } })
    content.focus()
    const before = calls.length
    socket.message({ data: JSON.stringify({ type: 'state-changed', updatedAt: Date.now() }) })
    await waitFor(() => expect(calls.slice(before)).toContain('GET /api/state'))
    await new Promise((resolveWait) => setTimeout(resolveWait, 30))
    const kept = view.getByLabelText('Contenido') as HTMLTextAreaElement
    expect(kept.value).toBe('Pan y le')
    expect(document.activeElement).toBe(kept)

    fireEvent.submit(document.querySelector('#note-form')!)
    await waitFor(() => expect(calls).toContain('PUT /api/state'))
    await waitFor(() => expect((view.getByLabelText('Contenido') as HTMLTextAreaElement).value).toBe(''))
    expect(view.getByText('Compra')).toBeTruthy()
  })
})

describe('comentarios desde otro dispositivo', () => {
  it('conserva lo escrito cuando la tablet cambia mientras se redacta', async () => {
    const { view, calls, socket } = await openFeedback([])
    const description = await waitFor(() => view.getByLabelText('Descripción') as HTMLTextAreaElement)
    fireEvent.input(description, { target: { value: 'Texto largo a medias' } })
    const before = calls.length
    socket.message({ data: JSON.stringify({ type: 'state-changed', updatedAt: Date.now() }) })
    await waitFor(() => expect(calls.slice(before)).toContain('GET /api/state'))
    await new Promise((resolveWait) => setTimeout(resolveWait, 30))
    expect((view.getByLabelText('Descripción') as HTMLTextAreaElement).value).toBe('Texto largo a medias')
    expect(view.getByLabelText('Descripción')).toBe(description)
  })

  it('no crea dos incidencias al pulsar enviar dos veces', async () => {
    let finish!: (value: Report) => void
    const { view, calls } = await openFeedback([], { create: () => new Promise((resolveCreate) => { finish = resolveCreate }) })
    fireEvent.change(await waitFor(() => view.getByLabelText('Título')), { target: { value: 'Letra más grande' } })
    const form = document.querySelector('#feedback-form')!
    fireEvent.submit(form)
    fireEvent.submit(form)
    expect(calls.filter((call) => call === 'POST /api/feedback')).toHaveLength(1)
    expect((form.querySelector('[type=submit]') as HTMLButtonElement).disabled).toBe(true)
    finish(report())
    await waitFor(() => expect(view.getByText(/Letra más grande/)).toBeInTheDocument())
    expect((view.getByLabelText('Título') as HTMLInputElement).value).toBe('')
    expect((form.querySelector('[type=submit]') as HTMLButtonElement).disabled).toBe(false)
  })

  it('consulta los estados al abrir, sin repetir los terminados', async () => {
    const { view, calls } = await openFeedback(
      [report(), report({ id: 'r2', title: 'Terminada', status: 'implemented' }), report({ id: 'r3', title: 'Sin enviar', status: 'failed', githubIssueNumber: null })],
      { refresh: () => report({ status: 'in_progress' }) },
    )
    await waitFor(() => expect(view.getByText('En desarrollo', { selector: '.feedback-status' })).toBeInTheDocument())
    expect(calls.filter((call) => call.endsWith('/refresh'))).toEqual(['POST /api/feedback/r1/refresh'])
  })

  it('distingue un estado sin cambios y muestra las incidencias cerradas', async () => {
    const { view } = await openFeedback([report({ id: 'r9', status: 'closed' }), report({ status: 'seen' })], { refresh: () => report({ status: 'seen' }) })
    await waitFor(() => expect(view.getByText('Cerrado', { selector: '.feedback-status' })).toBeInTheDocument())
    fireEvent.click(view.getAllByRole('button', { name: 'Actualizar estado' }).at(-1)!)
    await waitFor(() => expect(document.querySelector('#toast')).toHaveTextContent('Sin novedades: sigue en «Visto por el desarrollador».'))
  })
})
