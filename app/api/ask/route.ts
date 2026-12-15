import { ask } from '../../../lib/assistant/ask'
import { isConfigured } from '../../../lib/assistant/provider'
import { LIMITS } from '../../../lib/assistant/types'

// The assistant endpoint. The provider key is read here on the server and never reaches the browser.
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const NO_STORE = { 'cache-control': 'no-store' }

// Tells the panel whether the assistant is set up, before the reader types a question.
export function GET() {
  return Response.json({ configured: isConfigured() }, { headers: NO_STORE })
}

// Other websites must not spend this site's quota.
function fromAnotherSite(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return false
  try {
    return new URL(origin).host !== (request.headers.get('x-forwarded-host') ?? request.headers.get('host'))
  } catch {
    return true
  }
}

export async function POST(request: Request) {
  const tooLarge = Number(request.headers.get('content-length') ?? 0) > LIMITS.body * 3
  if (fromAnotherSite(request) || tooLarge) {
    return Response.json(
      { error: { code: 'invalid_request', message: 'This request is not allowed.' } },
      { status: tooLarge ? 413 : 403, headers: NO_STORE },
    )
  }
  const visitor = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown'
  const { status, body } = await ask(await request.text(), visitor)
  return Response.json(body, { status, headers: NO_STORE })
}
