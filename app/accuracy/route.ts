import { markedRuns } from '../../evals/log'
import { report } from '../../evals/report'

// The accuracy dashboard. Built once per deployment from the marked runs in evals/runs.
export const dynamic = 'force-static'

export function GET() {
  const runs = markedRuns()
  if (!runs.length) return new Response('No accuracy test has been marked yet.', { status: 404 })
  return new Response(report(runs), { headers: { 'content-type': 'text/html; charset=utf-8' } })
}
