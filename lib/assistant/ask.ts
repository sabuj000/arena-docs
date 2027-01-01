import { nav } from '../nav'
import { buildReply, toSource } from './answer'
import { loadPassages } from './passages'
import { buildPrompt } from './prompt'
import { askModel, isConfigured, ProviderError, type Usage } from './provider'
import { buildPassageIndex, retrieve, type Index } from './retrieve'
import type { AskError, AskReply, AskRequest, ErrorCode } from './types'
import { InvalidRequest, parseRequest } from './validate'
import { cached, cacheKey, remember } from './starter-cache'
import { checkVisitor } from './visitor-limit'

// One question from start to finish: check it, find sections, ask the model, check the citations.

const PAGES = nav.flatMap((group) => group.items.map((item) => item.href))

let index: Index | null = null

// usage and fromCache stay on the server: the eval runner reads them, the reader never sees them.
type Result = { status: number; body: AskReply | AskError; usage?: Usage; fromCache?: boolean }

const failure = (status: number, code: ErrorCode, message: string, extra: { retryAfter?: number } = {}): Result => ({
  status,
  body: { error: { code, message, ...extra } },
})

export async function ask(body: string, visitor: string): Promise<Result> {
  let request: AskRequest
  try {
    request = parseRequest(body, PAGES)
  } catch (error) {
    if (error instanceof InvalidRequest) return failure(400, 'invalid_request', error.message)
    throw error
  }
  if (!isConfigured()) return failure(503, 'not_configured', 'The assistant is not set up on this site.')

  // A cached answer uses no quota, so it does not count towards the visitor's limit either.
  const key = cacheKey(request)
  const hit = cached(key)
  if (hit) return { status: 200, body: hit, fromCache: true }

  const wait = checkVisitor(visitor)
  if (wait > 0) return failure(429, 'too_many_requests', 'You have asked several questions in a short time.', { retryAfter: wait })

  index ??= buildPassageIndex(loadPassages())
  const found = retrieve(index, {
    question: request.question,
    earlier: request.history.filter((message) => message.role === 'user').map((message) => message.content),
    path: request.path,
    section: request.section,
    selection: request.selection,
  })
  const { system, messages, used } = buildPrompt(request, found)
  try {
    const { draft, usage, model } = await askModel(system, messages)
    const reply = buildReply(draft, used, found)
    // A "not found" might be a bad moment for the model, so only real answers are kept.
    if (reply.status === 'answered') remember(key, reply)
    // Counts only, so the logs show quota use without the question or the answer.
    if (usage) console.log(`Assistant: ${reply.status} with ${model}, ${usage.prompt} prompt + ${usage.answer} answer tokens`)
    return { status: 200, body: reply, usage }
  } catch (error) {
    if (!(error instanceof ProviderError)) throw error
    // The reason is logged without the question, the answer or the key.
    console.error(`Assistant: ${error.message}`)
    const result =
      error.kind === 'busy'
        ? failure(503, 'busy', 'The assistant has reached its free limit for now.', { retryAfter: error.retryAfter })
        : failure(502, 'unavailable', 'The assistant could not answer.')
    return { ...result, body: { ...(result.body as AskError), suggestions: found.slice(0, 3).map(toSource) } }
  }
}
