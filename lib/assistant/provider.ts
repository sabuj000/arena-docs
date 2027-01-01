import type { Draft } from './answer'
import type { ChatMessage } from './types'

// Tokens one answer used, as the provider counted them. The free plan limits tokens, not money.
export type Usage = { prompt: number; answer: number }
export type Drafted = { draft: Draft; usage?: Usage; model: string }

// The only file that knows about the model provider. To change provider, replace askModel and isConfigured.
// Groq hosts open models on a free plan: https://console.groq.com/docs/rate-limits

const TIMEOUT_MS = 20_000
const MAX_ANSWER_TOKENS = 1600 // includes the model's reasoning

const settings = () => ({
  key: process.env.GROQ_API_KEY?.trim() ?? '',
  url: process.env.ASSISTANT_BASE_URL?.trim() || 'https://api.groq.com/openai/v1',
  // Free limits are listed per model, so the second one is tried when the first is busy.
  models: [
    process.env.ASSISTANT_MODEL?.trim() || 'openai/gpt-oss-120b',
    process.env.ASSISTANT_FALLBACK_MODEL?.trim() || 'openai/gpt-oss-20b',
  ],
})

export const isConfigured = () => settings().key !== ''

export class ProviderError extends Error {
  kind: 'busy' | 'unavailable'
  retryAfter?: number

  constructor(kind: 'busy' | 'unavailable', detail: string, retryAfter?: number) {
    super(detail)
    this.kind = kind
    this.retryAfter = retryAfter
  }
}

const DRAFT_SCHEMA = {
  type: 'object',
  properties: { supported: { type: 'boolean' }, answer: { type: 'string' } },
  required: ['supported', 'answer'],
  additionalProperties: false,
}

function parseDraft(content: unknown): Draft {
  try {
    const draft = JSON.parse(String(content)) as Partial<Draft>
    if (typeof draft.supported === 'boolean' && typeof draft.answer === 'string') return draft as Draft
  } catch {
    // Reported below.
  }
  throw new ProviderError('unavailable', 'The model reply was not in the expected format')
}

function readUsage(usage: unknown): Usage | undefined {
  const { prompt_tokens: prompt, completion_tokens: answer } = (usage ?? {}) as Record<string, unknown>
  return typeof prompt === 'number' && typeof answer === 'number' ? { prompt, answer } : undefined
}

async function callModel(model: string, system: string, messages: ChatMessage[]): Promise<Drafted> {
  const { key, url } = settings()
  let response: Response
  try {
    response = await fetch(`${url}/chat/completions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: system }, ...messages],
        temperature: 0.1,
        max_completion_tokens: MAX_ANSWER_TOKENS,
        reasoning_effort: 'medium',
        include_reasoning: false,
        response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema: DRAFT_SCHEMA } },
      }),
    })
  } catch {
    throw new ProviderError('unavailable', 'The provider did not respond')
  }
  if (response.status === 429) {
    const wait = Math.ceil(Number(response.headers.get('retry-after')))
    throw new ProviderError('busy', 'The provider limit is used up', wait > 0 ? wait : undefined)
  }
  if (!response.ok) throw new ProviderError('unavailable', `The provider returned ${response.status}`)
  const data = (await response.json().catch(() => null)) as { choices?: { message?: { content?: unknown } }[]; usage?: unknown } | null
  return { draft: parseDraft(data?.choices?.[0]?.message?.content), usage: readUsage(data?.usage), model }
}

export async function askModel(system: string, messages: ChatMessage[]): Promise<Drafted> {
  const [first, second] = settings().models
  try {
    return await callModel(first, system, messages)
  } catch (error) {
    if (!(error instanceof ProviderError)) throw error
    try {
      return await callModel(second, system, messages)
    } catch (fallback) {
      // If either model is only busy, waiting will help, so report that one.
      const errors = [error, fallback].filter((item): item is ProviderError => item instanceof ProviderError)
      const busy = errors.filter((item) => item.kind === 'busy').sort((a, b) => (a.retryAfter ?? Infinity) - (b.retryAfter ?? Infinity))
      throw busy[0] ?? error
    }
  }
}
