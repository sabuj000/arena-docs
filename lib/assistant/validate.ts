import { LIMITS, type AskRequest, type ChatMessage } from './types'

// Checks a request before any work is done. The limits also keep each question small enough for the free plan.

export class InvalidRequest extends Error {}

function text(value: unknown, name: string, max: number): string {
  if (typeof value !== 'string') throw new InvalidRequest(`${name} must be text.`)
  const trimmed = value.trim()
  if (trimmed.length > max) throw new InvalidRequest(`${name} is too long. The limit is ${max} characters.`)
  return trimmed
}

function history(value: unknown): ChatMessage[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw new InvalidRequest('history must be a list.')
  if (value.length > LIMITS.messages) throw new InvalidRequest(`history is too long. The limit is ${LIMITS.messages} messages.`)
  return value.map((item: unknown) => {
    const { role, content } = (item ?? {}) as Record<string, unknown>
    if (role !== 'user' && role !== 'assistant') throw new InvalidRequest('Each message needs the role user or assistant.')
    return { role, content: text(content, 'Each message', LIMITS.message) }
  })
}

export function parseRequest(body: string, pages: string[]): AskRequest {
  if (body.length > LIMITS.body) throw new InvalidRequest('The request is too large.')
  let data: Record<string, unknown>
  try {
    data = JSON.parse(body) as Record<string, unknown>
  } catch {
    throw new InvalidRequest('The request is not valid JSON.')
  }
  if (typeof data !== 'object' || data === null) throw new InvalidRequest('The request is not valid JSON.')

  const question = text(data.question, 'question', LIMITS.question)
  if (!question) throw new InvalidRequest('Type a question first.')
  const path = text(data.path, 'path', 200)
  if (!pages.includes(path)) throw new InvalidRequest('path is not a page in these docs.')
  return {
    question,
    path,
    section: data.section === undefined ? undefined : text(data.section, 'section', 200) || undefined,
    selection: data.selection === undefined ? undefined : text(data.selection, 'selection', LIMITS.selection) || undefined,
    history: history(data.history),
  }
}
