import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ReleaseNotes } from '../components/settings/ReleaseNotes'
import { parseReleaseNotes } from '../components/settings/releaseNotesFormat'

describe('novedades de una versión', () => {
  it('separa listas, párrafos y líneas partidas sin mostrar Markdown', () => {
    expect(parseReleaseNotes('## Novedades\n\n- Primera mejora\n  que continúa.\n- **Segunda** en `dev`.\n\nNota final.')).toEqual([
      { kind: 'list', items: ['Primera mejora que continúa.', 'Segunda en dev.'] },
      { kind: 'text', text: 'Nota final.' },
    ])
  })

  it('muestra una lista real y omite el número si solo hay una versión', () => {
    render(<ReleaseNotes text={'Versión 0.6.1\n- Uno.\n- Dos.'} />)
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Uno.', 'Dos.'])
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
  })

  it('identifica cada versión cuando se han saltado varias', () => {
    render(<ReleaseNotes text={'Versión 0.5.2\n- Uno.\n\nVersión 0.6.1\n- Dos.'} />)
    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual(['Versión 0.5.2', 'Versión 0.6.1'])
    expect(screen.getAllByRole('list')).toHaveLength(2)
  })
})
