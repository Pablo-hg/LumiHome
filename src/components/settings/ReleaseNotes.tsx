import { tx } from '../../i18n'
import { parseReleaseNotes } from './releaseNotesFormat'

export function ReleaseNotes({ text }: { text: string }) {
  const blocks = parseReleaseNotes(text)
  // Con una sola versión, su número ya aparece en la tarjeta.
  const showVersions = blocks.filter((block) => block.kind === 'version').length > 1

  return (
    <div className="app-update-notes-body">
      {blocks.map((block, index) => {
        if (block.kind === 'list') {
          return <ul key={index}>{block.items.map((item, itemIndex) => <li key={itemIndex}>{item}</li>)}</ul>
        }
        if (block.kind === 'version') {
          return showVersions ? <h3 key={index}>{tx('Versión {{version}}', { version: block.version })}</h3> : null
        }
        return <p key={index}>{block.text}</p>
      })}
    </div>
  )
}
