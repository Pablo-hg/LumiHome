import { describe, expect, it } from 'vitest'
import { arrangeWidgets, DASHBOARD_COLUMNS, DASHBOARD_ROWS, DEFAULT_WIDGETS, placeWidgets, readWidgets, type WidgetPosition } from '../widgetLayout'

function overlaps(first: WidgetPosition, second: WidgetPosition) {
  return first.x < second.x + second.width && first.x + first.width > second.x && first.y < second.y + second.height && first.y + first.height > second.y
}

describe('layouts de widgets', () => {
  it('normaliza posiciones fuera del grid y restaura widgets que faltan', () => {
    const widgets = readWidgets([{ id: 'clock', visible: true, layouts: {
      landscape: { x: 20, y: -5, width: 2, height: 1 },
      portrait: { x: 9, y: 9, width: 1, height: 1 },
    } }])

    expect(widgets).toHaveLength(DEFAULT_WIDGETS.length)
    expect(widgets.find((widget) => widget.id === 'clock')?.layouts).toEqual({
      landscape: { x: 2, y: 0, width: 2, height: 1 },
      portrait: { x: 2, y: 3, width: 1, height: 1 },
    })
  })

  it('recoloca el resto de widgets sin solapamientos', () => {
    const arranged = arrangeWidgets(DEFAULT_WIDGETS, 'landscape', 'weather', { x: 0, y: 0, width: 1, height: 1 })
    expect(arranged).not.toBeNull()
    const placed = placeWidgets(arranged!, 'landscape')
    for (let index = 0; index < placed.length; index += 1) {
      for (let other = index + 1; other < placed.length; other += 1) {
        expect(overlaps(placed[index].layout, placed[other].layout)).toBe(false)
      }
    }
    expect(placed.find((widget) => widget.id === 'weather')?.layout).toEqual({ x: 0, y: 0, width: 1, height: 1 })
  })

  it('rechaza una configuración cuya superficie no cabe en el grid', () => {
    const oversized = DEFAULT_WIDGETS.map((widget) => ({
      ...widget,
      layouts: { ...widget.layouts, landscape: { x: 0, y: 0, width: 4, height: 3 } },
    }))
    expect(arrangeWidgets(oversized, 'landscape', 'clock', oversized[0].layouts.landscape)).toBeNull()
  })

  it.each(['landscape', 'portrait'] as const)('recupera un widget reactivado desde el móvil sin crear filas fuera del grid %s', orientation => {
    const widgets = DEFAULT_WIDGETS.map(widget => ({
      ...widget,
      visible: widget.id === 'agenda' || widget.id === 'clock',
      layouts: {
        ...widget.layouts,
        [orientation]: widget.id === 'agenda' ? { x: 0, y: 0, width: DASHBOARD_COLUMNS[orientation], height: DASHBOARD_ROWS[orientation] } : widget.layouts[orientation],
      },
    }))
    const restored = readWidgets(widgets)
    const placed = placeWidgets(restored, orientation)
    expect(placed.map(widget => widget.id)).toEqual(expect.arrayContaining(['agenda', 'clock']))
    for (const { layout } of placed) {
      expect(layout.x + layout.width).toBeLessThanOrEqual(DASHBOARD_COLUMNS[orientation])
      expect(layout.y + layout.height).toBeLessThanOrEqual(DASHBOARD_ROWS[orientation])
    }
    expect(overlaps(placed[0].layout, placed[1].layout)).toBe(false)
    expect(restored.find(widget => widget.id === 'clock')?.layouts[orientation]).toEqual(placed.find(widget => widget.id === 'clock')?.layout)
  })

  it('llena la pantalla horizontal en una instalación nueva, sin huecos', () => {
    const placed = placeWidgets(readWidgets(undefined), 'landscape')
    const area = placed.reduce((total, { layout }) => total + layout.width * layout.height, 0)
    expect(area).toBe(DASHBOARD_COLUMNS.landscape * DASHBOARD_ROWS.landscape)
  })
})
