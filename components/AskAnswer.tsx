import Link from 'next/link'
import { Fragment, type ReactNode } from 'react'
import type { Source } from '../lib/assistant/types'

// Draws an answer. It knows paragraphs, lists, code, bold and [1] citations, and shows anything else as plain
// text, so a model reply can never add HTML or a link of its own.

export const sourceName = (source: Source) => (source.section ? `${source.page} › ${source.section}` : source.page)

type Props = { text: string; sources: Source[]; onFollow: () => void }

function inline(text: string, { sources, onFollow }: Omit<Props, 'text'>): ReactNode {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*|\[\d+\])/).map((part, index) => {
    if (index % 2 === 0) return <Fragment key={index}>{part}</Fragment>
    if (part.startsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>
    if (part.startsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
    const source = sources[Number(part.slice(1, -1)) - 1]
    if (!source) return <Fragment key={index}>{part}</Fragment>
    return (
      <Link key={index} href={source.url} className="ask-cite" aria-label={`Source: ${sourceName(source)}`} onClick={onFollow}>
        {part}
      </Link>
    )
  })
}

export function AskAnswer({ text, ...rest }: Props) {
  const blocks: ReactNode[] = []
  text.split(/```\w*\n?([\s\S]*?)(?:```|$)/).forEach((part, index) => {
    if (index % 2 === 1) {
      blocks.push(
        <pre key={index} tabIndex={0}>
          <code>{part.trimEnd()}</code>
        </pre>,
      )
      return
    }
    let list: string[] = []
    let paragraph: string[] = []
    const flush = () => {
      const key = `${index}-${blocks.length}`
      if (paragraph.length) blocks.push(<p key={key}>{inline(paragraph.join(' '), rest)}</p>)
      if (list.length) {
        blocks.push(
          <ul key={key}>
            {list.map((item, at) => (
              <li key={at}>{inline(item, rest)}</li>
            ))}
          </ul>,
        )
      }
      paragraph = []
      list = []
    }
    for (const line of part.split('\n')) {
      const item = /^\s*(?:[-*]|\d+\.)\s+(.*)$/.exec(line)
      if (item) {
        if (paragraph.length) flush()
        list.push(item[1])
      } else if (line.trim()) {
        if (list.length) flush()
        paragraph.push(line.trim())
      } else flush()
    }
    flush()
  })
  return <div className="ask-answer">{blocks}</div>
}
