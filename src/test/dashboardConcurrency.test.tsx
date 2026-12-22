import { act, renderHook } from '@testing-library/react'
import { useRef, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mergeDashboardState } from '../dashboardMerge'
import { loadDashboardState, type DashboardState } from '../dashboardState'
import { useDashboardPersistence } from '../hooks/useDashboardPersistence'

const native = vi.hoisted(() => ({
  value: null as string | null, updatedAt: null as number | null, failures: 0, writes: 0,
}))
vi.mock('../appStorage', () => ({
  DASHBOARD_STORAGE_KEY: 'dashboard-state', WEATHER_STORAGE_KEY: 'weather', usesNativeAppStorage: () => true,
  readAppStorage: async () => null,
  readAppStorageRecord: async () => ({ value: native.value, updatedAt: native.updatedAt }),
  // Same contract as AppStoragePlugin.set with writeStorageIfUnchanged.
  writeAppStorage: async (_key: string, value: string, { expectedUpdatedAt }: { expectedUpdatedAt: number | null }) => {
    if (native.failures > 0) { native.failures -= 1; throw new Error('disk') }
    if (native.updatedAt !== expectedUpdatedAt) return { conflict: true, value: native.value, updatedAt: native.updatedAt }
    native.value = value
    native.updatedAt = (native.updatedAt ?? 0) + 1
    native.writes += 1
    return { updatedAt: native.updatedAt }
  },
}))

const initial = loadDashboardState(JSON.stringify({
  notes: [{ id: 'a', title: 'Compra', content: 'Pan' }, { id: 'b', title: 'Casa', content: 'Luz' }],
  calendarEvents: [{ id: 'e', title: 'Médico', date: '2026-12-28', endDate: '2026-12-28', startTime: '10:00', endTime: '11:00', allDay: false }],
}))
const stored = () => loadDashboardState(native.value!)
const phoneWrites = (change: (state: DashboardState) => DashboardState) => {
  native.value = JSON.stringify(change(stored()))
  native.updatedAt! += 1
}
const editNote = (id: string, change: object) => (state: DashboardState): DashboardState => ({ ...state, notes: state.notes.map((note) => note.id === id ? { ...note, ...change } : note) })

function mount() {
  return renderHook(() => {
    const [state, setState] = useState(() => loadDashboardState('{}'))
    const stateRef = useRef(state)
    const ready = useDashboardPersistence({ state, stateRef, setState })
    return { state, setState, ready }
  })
}

describe('guardado simultáneo desde la tablet y el móvil', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    Object.assign(native, { value: JSON.stringify(initial), updatedAt: 1, failures: 0, writes: 0 })
  })
  afterEach(() => vi.useRealTimers())

  it('conserva un cambio del móvil que la tablet todavía no había leído', async () => {
    const { result } = mount()
    await act(async () => {})
    expect(result.current.ready).toBe(true)
    phoneWrites(editNote('a', { content: 'Pan y leche' }))
    await act(async () => { result.current.setState(editNote('b', { content: 'Luz y agua' })) })

    for (const state of [stored(), result.current.state]) {
      expect(state.notes.map((note) => note.content)).toEqual(['Pan y leche', 'Luz y agua'])
    }
  })

  it('recibe los cambios del móvil sin volver a escribirlos', async () => {
    const { result } = mount()
    await act(async () => {})
    phoneWrites(editNote('a', { title: 'Mercado' }))
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000) })
    expect(result.current.state.notes[0].title).toBe('Mercado')
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000) })
    expect(native.writes).toBe(0)
  })

  it('guarda todas las ediciones encadenadas y termina con la última', async () => {
    const { result } = mount()
    await act(async () => {})
    act(() => result.current.setState(editNote('a', { content: '1' })))
    act(() => result.current.setState(editNote('a', { content: '12' })))
    act(() => result.current.setState(editNote('a', { content: '123' })))
    await act(async () => {})
    expect(stored().notes[0].content).toBe('123')
  })

  it('reintenta un guardado que ha fallado', async () => {
    const { result } = mount()
    await act(async () => {})
    native.failures = 1
    await act(async () => { result.current.setState(editNote('a', { content: 'Importante' })) })
    expect(stored().notes[0].content).toBe('Pan')
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000) })
    expect(stored().notes[0].content).toBe('Importante')
  })
})

describe('mergeDashboardState', () => {
  it('une elementos creados en ambos lados y respeta los borrados sin editar', () => {
    const local = { ...initial, notes: [{ ...initial.notes[0], id: 'tablet' }, ...initial.notes] }
    const remote = { ...initial, notes: [{ ...initial.notes[0], id: 'movil' }, initial.notes[0]] }
    expect(mergeDashboardState(initial, local, remote).notes.map((note) => note.id).sort()).toEqual(['a', 'movil', 'tablet'])
  })

  it('no borra un elemento que el otro lado acaba de editar', () => {
    const local = { ...initial, notes: [initial.notes[0]] }
    const remote = editNote('b', { content: 'Factura pagada' })(initial)
    expect(mergeDashboardState(initial, local, remote).notes.find((note) => note.id === 'b')?.content).toBe('Factura pagada')
  })

  it('no mezcla el inicio y el fin de un mismo evento', () => {
    const edit = (change: object) => ({ ...initial, calendarEvents: initial.calendarEvents.map((event) => ({ ...event, ...change })) })
    const [event] = mergeDashboardState(initial, edit({ startTime: '18:00', endTime: '19:00' }), edit({ endTime: '10:30', notes: 'Llevar informe' })).calendarEvents
    expect(event).toMatchObject({ startTime: '18:00', endTime: '19:00', notes: 'Llevar informe' })
  })

  it('combina preferencias distintas aunque cambie el orden de las claves', () => {
    const local = { ...initial, preferences: { ...initial.preferences, brightness: 33 } }
    const reordered = Object.fromEntries(Object.entries(initial.preferences).reverse()) as unknown as DashboardState['preferences']
    const remote = { ...initial, preferences: { ...reordered, themeId: 'nordic' as const } }
    expect(mergeDashboardState(initial, local, remote).preferences).toMatchObject({ brightness: 33, themeId: 'nordic' })
  })
})
