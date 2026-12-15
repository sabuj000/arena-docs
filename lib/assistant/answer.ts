import type { Passage } from './passages'
import type { AskReply, Source } from './types'

// Turns the model's draft into a reply the reader can check. The model only gives source numbers.
// The links come from our own list, so it cannot invent one.

export type Draft = { supported: boolean; answer: string }

export const toSource = ({ page, section, url }: Passage): Source => ({ page, section, url })

// Runs a change on prose only, so "items[0]" inside code is never read as a citation.
function outsideCode(text: string, change: (prose: string) => string): string {
  return text
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/)
    .map((part, index) => (index % 2 === 1 ? part : change(part)))
    .join('')
}

export function buildReply(draft: Draft, used: Passage[], suggestions: Passage[]): AskReply {
  const cited: Passage[] = []
  const answer = outsideCode(draft.answer, (prose) =>
    prose
      .replace(/\[([^\]]+)\]\((?:[^()\s]|\([^()]*\))+\)/g, '$1')
      .replace(/\s*(?:\[|【)\s*(\d+(?:\s*,\s*\d+)*)(?:†[^\]】]*)?(?:\]|】)/g, (_match, list: string) => {
        const numbers = list.split(',').flatMap((item) => {
          const passage = used[Number(item) - 1]
          if (!passage) return []
          if (!cited.includes(passage)) cited.push(passage)
          return [cited.indexOf(passage) + 1]
        })
        return numbers.length ? ` ${numbers.map((number) => `[${number}]`).join('')}` : ''
      })
      .replace(/(\[\d+\])(?:\s*\1)+/g, '$1'),
  ).trim()

  // An answer with no valid source is treated as no answer.
  if (!draft.supported || !answer || cited.length === 0) {
    return { status: 'not_found', suggestions: suggestions.slice(0, 3).map(toSource) }
  }
  return { status: 'answered', answer, sources: cited.map(toSource) }
}
