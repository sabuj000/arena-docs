import type { Passage } from './passages'

// Finds the docs sections most likely to answer a question, with BM25 keyword ranking.
// The site search needs every word to match, which suits short queries but not full questions.

const MAX_PASSAGES = 7
const FROM_THIS_PAGE = 3 // the best sections of the reader's page are always sent
const MAX_PASSAGES_OF_PAGE = 14 // for "summarize this page", enough for the longest page
const MAX_PASSAGE_CHARS = 2200

const STOP_WORDS = new Set(
  ('a about am an and any are as at be been but by can could did do does for from get had has have how i if in into is it its ' +
    'just me my need of on or our please should so some tell than that the their them then there these they this to up us use ' +
    'want was we what when where which who why will with would you your').split(' '),
)

// Cuts common endings so that "refunded", "refunds" and "refund" match.
function stem(word: string): string {
  if (word.length < 5 || word.includes('_')) return word.replace(/([^s])s$/, '$1')
  return word
    .replace(/ies$/, 'y')
    .replace(/(?:ing|ed|es|s)$/, '')
    .replace(/(.)\1$/, '$1')
    .replace(/e$/, '')
}

// Codes such as match_not_startable count as one word and as their parts.
export function words(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+(?:_[a-z0-9]+)*/g) ?? [])
    .flatMap((word) => (word.includes('_') ? [word, ...word.split('_')] : [word]))
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word))
    .map(stem)
}

// Words readers use for things the docs name differently. Add a line when a real question misses its section.
const SYNONYMS: [reader: string, docs: string][] = [
  ['login signin sign password credentials', 'authentication key'],
  ['money reimburse', 'refund purchase'],
  ['buy pay payment price charge charged checkout', 'purchase'],
  ['user account gamer person people somebody opponent', 'player'],
  ['nickname username', 'display_name'],
  ['game round session', 'match'],
  ['stop abort quit', 'cancel end'],
  ['began begin begun', 'start active'],
  ['wipe clear erase remove', 'delete reset'],
  ['change edit modify rename', 'update'],
  ['points', 'score'],
  ['winning ranking standings top', 'leaderboard rank entries'],
  ['tie tied same', 'equal share'],
  ['badge trophy milestone', 'achievement unlock'],
  ['give reward prize free', 'grant'],
  ['spend', 'consume'],
  ['message', 'event'],
  ['notification callback alert', 'webhook event endpoint'],
  ['down offline unreachable', 'retries'],
  ['throttle throttled throttling quota', 'rate limit 429'],
  ['timeout timed resend again duplicate twice', 'retry idempotency'],
  ['batch page next', 'pagination cursor'],
  ['library package client', 'sdk'],
  ['genuine really trust fake spoof', 'verify signature'],
]
const SYNONYM_WEIGHT = 0.6

const synonyms = new Map<string, string[]>()
for (const [reader, docs] of SYNONYMS) for (const word of words(reader)) synonyms.set(word, words(docs))

type Entry = { passage: Passage; counts: Map<string, number>; length: number }
export type Index = { entries: Entry[]; rarity: Map<string, number>; averageLength: number }

// Words in the heading and page title count more than words in the body.
export function buildPassageIndex(passages: Passage[]): Index {
  const entries = passages.map((passage) => {
    const counts = new Map<string, number>()
    const add = (text: string, weight: number) => {
      for (const word of words(text)) counts.set(word, (counts.get(word) ?? 0) + weight)
    }
    add(passage.section, 4)
    add(passage.page, 2)
    add(passage.text, 1)
    return { passage, counts, length: words(passage.text).length }
  })
  const documents = new Map<string, number>()
  for (const entry of entries) for (const word of entry.counts.keys()) documents.set(word, (documents.get(word) ?? 0) + 1)
  const rarity = new Map(
    [...documents].map(([word, seen]) => [word, Math.log(1 + (entries.length - seen + 0.5) / (seen + 0.5))]),
  )
  return { entries, rarity, averageLength: entries.reduce((sum, entry) => sum + entry.length, 0) / entries.length }
}

const THIS_PAGE = /\b(?:this|the current) (?:page|guide|article|doc|document)\b/i

export type Query = {
  question: string
  earlier?: string[] // the reader's earlier questions, so "what about refunds?" keeps its subject
  path?: string // the page the reader is on
  section?: string // the anchor of the section the reader is in
  selection?: string // the text the reader highlighted
}

export function retrieve(index: Index, query: Query, limit = MAX_PASSAGES): Passage[] {
  const weights = new Map<string, number>()
  const add = (text: string, weight: number) => {
    const raise = (word: string, value: number) => weights.set(word, Math.max(weights.get(word) ?? 0, value))
    for (const word of new Set(words(text))) {
      raise(word, weight)
      for (const synonym of synonyms.get(word) ?? []) raise(synonym, weight * SYNONYM_WEIGHT)
    }
  }
  for (const earlier of query.earlier ?? []) add(earlier, 0.35)
  if (query.selection) add(query.selection, 0.35)
  add(query.question.replace(THIS_PAGE, ' '), 1)

  const aboutThisPage = THIS_PAGE.test(query.question)
  const current = query.section ? `${query.path}#${query.section}` : query.path
  const scored = index.entries.map(({ passage, counts, length }, order) => {
    let score = 0
    for (const [word, weight] of weights) {
      const count = counts.get(word)
      if (!count) continue
      score += weight * (index.rarity.get(word) ?? 0) * ((count * 2.2) / (count + 1.2 * (0.4 + 0.6 * (length / index.averageLength))))
    }
    // The current page is a hint: it lifts its own sections a little.
    // It comes first only when the reader says "this page".
    if (passage.path === query.path) score = score * 1.2 + (aboutThisPage ? 1000 : 0.5)
    return { passage, score, order }
  })
  const ranked = scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((item) => item.passage)

  // Some sections get a place whatever their score: the one the reader highlighted or asked from, the best
  // one for the previous question, so "which errors can it return?" keeps its subject, and the best ones
  // on the reader's page, because most questions are about the page in front of them.
  const previous = query.earlier?.at(-1)
  const pinned = [
    query.section ? index.entries.find((entry) => entry.passage.url === current)?.passage : undefined,
    previous ? retrieve(index, { question: previous, path: query.path }, 1)[0] : undefined,
    ...(limit > 1 ? ranked.filter((passage) => passage.path === query.path).slice(0, FROM_THIS_PAGE) : []),
  ].filter((passage) => passage !== undefined)
  const all = [...new Set([...pinned, ...ranked])]
  if (aboutThisPage) return all.filter((passage) => passage.path === query.path).slice(0, MAX_PASSAGES_OF_PAGE)
  return all.slice(0, limit)
}

const LANGUAGES: Record<string, RegExp> = {
  bash: /\b(curl|bash|shell)\b/i,
  ts: /\b(typescript|javascript|node|ts|js)\b/i,
  python: /\bpython\b/i,
  php: /\bphp\b/i,
}

// Endpoint sections repeat one example in four languages. Keep the one the reader asked for, or cURL.
export function passageForPrompt(passage: Passage, question: string): string {
  const wanted = Object.keys(LANGUAGES).find((language) => LANGUAGES[language].test(question)) ?? 'bash'
  const text = passage.text.replace(/(?:```(?:bash|ts|python|php)\n[\s\S]*?\n```\s*){2,}/g, (run) => {
    const blocks = run.match(/```\w+\n[\s\S]*?\n```/g) ?? []
    return `${blocks.find((block) => block.startsWith(`\`\`\`${wanted}\n`)) ?? blocks[0]}\n\n`
  })
  return text.length > MAX_PASSAGE_CHARS ? `${text.slice(0, MAX_PASSAGE_CHARS)}\n[cut]` : text
}
