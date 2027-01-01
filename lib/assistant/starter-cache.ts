import { STARTERS, type AskReply, type AskRequest } from './types'

// Answers to the page and section starter buttons. Every reader who presses one on the same page gets
// the same answer, so it is asked once and then served from here. This saves the shared free quota.
// The cache lives in memory: each server instance keeps its own, and a new deployment starts empty,
// so an answer never outlives the docs it came from. Nothing a reader types is kept.

const CACHEABLE = new Set<string>([...STARTERS.page, ...STARTERS.section])
const MAX_ENTRIES = 500

const answers = new Map<string, AskReply>()

// Only a starter with nothing else attached has one right answer for everyone.
export function cacheKey(request: AskRequest): string | null {
  if (!CACHEABLE.has(request.question) || request.history.length > 0 || request.selection) return null
  return `${request.path}#${request.section ?? ''}\n${request.question}`
}

export const cached = (key: string | null): AskReply | undefined => (key ? answers.get(key) : undefined)

export function remember(key: string | null, reply: AskReply) {
  if (!key) return
  answers.delete(key)
  answers.set(key, reply)
  if (answers.size > MAX_ENTRIES) answers.delete(answers.keys().next().value as string)
}

// For tests.
export const clearCache = () => answers.clear()
