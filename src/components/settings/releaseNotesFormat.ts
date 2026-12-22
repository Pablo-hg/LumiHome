export type ReleaseNotesBlock =
  | { kind: 'version'; version: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'text'; text: string }

/** Convierte el Markdown sencillo de las novedades en bloques, sin interpretar HTML. */
export function parseReleaseNotes(source: string): ReleaseNotesBlock[] {
  const blocks: ReleaseNotesBlock[] = []
  let continues = false
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim().replace(/`|\*\*/g, '')
    if (!line || /^#+\s*Novedades$/i.test(line)) {
      continues = false
      continue
    }
    const last = blocks.at(-1)
    const version = /^Versión (\d+(?:\.\d+)+)$/.exec(line)
    const item = /^[-*•]\s+(.+)$/.exec(line)
    if (version) {
      blocks.push({ kind: 'version', version: version[1] })
      continues = false
    } else if (item) {
      if (last?.kind === 'list') last.items.push(item[1])
      else blocks.push({ kind: 'list', items: [item[1]] })
      continues = true
    } else if (continues && last?.kind === 'list') {
      last.items[last.items.length - 1] += ` ${line}`
    } else if (continues && last?.kind === 'text') {
      last.text += ` ${line}`
    } else {
      blocks.push({ kind: 'text', text: line.replace(/^#+\s*/, '') })
      continues = true
    }
  }
  return blocks
}
