import { execFileSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { ask } from '../lib/assistant/ask'
import { isConfigured } from '../lib/assistant/provider'
import { DIR, isComplete, loadQuestions, loadRun, runFiles, saveRun, type Run } from './log'

// Asks every question in questions.json and saves the replies. Uses real quota, so run it by hand: npm run eval

const PAUSE_MS = Number(process.env.EVAL_PAUSE_MS ?? 20_000) // keeps within the free limit on tokens per minute
const LONGEST_WAIT_S = 120 // a longer wait means the daily limit is used up

if (!isConfigured()) {
  console.error('GROQ_API_KEY is not set. Add it to .env.local first.')
  process.exit(1)
}

// Score one model only. Without this, a busy moment would mix in answers from the fallback model.
const model = process.env.ASSISTANT_MODEL?.trim() || 'openai/gpt-oss-120b'
process.env.ASSISTANT_FALLBACK_MODEL = model

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const code = git('rev-parse', '--short', 'HEAD') + (git('status', '--porcelain', '--', 'app', 'lib', 'openapi') ? ' with local changes' : '')

const questions = loadQuestions()
mkdirSync(join(DIR, 'runs'), { recursive: true })

// Carry on with the last run if it stopped early and nothing has changed since.
let file = runFiles().at(-1) ?? ''
let run: Run | null = file ? loadRun(file) : null
const sameQuestions = run?.results.every((result, i) => result.question === questions[i]?.question) && run.questions === questions.length
if (!run || isComplete(run) || run.code !== code || run.model !== model || !sameQuestions) {
  const startedAt = new Date().toISOString()
  file = `${startedAt.slice(0, 16).replace('T', '-').replace(':', '')}.json`
  run = { startedAt, model, code, questions: questions.length, results: [] }
} else {
  console.log(`Continuing ${file} from question ${run.results.length + 1}.`)
}

while (run.results.length < questions.length) {
  const number = run.results.length + 1
  const question = questions[number - 1]
  const request = JSON.stringify({ question: question.question, path: question.page, history: [] })
  const { body, usage } = await ask(request, `eval-${number}-${Date.now()}`)

  if ('error' in body) {
    const wait = body.error.retryAfter ?? 60
    if (body.error.code !== 'busy' || wait > LONGEST_WAIT_S) {
      console.error(`Stopped at question ${number}: ${body.error.message} Run npm run eval again later to carry on.`)
      process.exit(1)
    }
    console.log(`The free limit is busy. Waiting ${wait} seconds.`)
    await sleep(wait * 1000)
    continue
  }

  run.results.push({
    ...question,
    status: body.status,
    answer: body.status === 'answered' ? body.answer : '',
    sources: body.status === 'answered' ? body.sources.map((source) => source.url) : [],
    ...(usage ? { tokens: usage } : {}),
  })
  saveRun(file, run)
  console.log(`${number}/${questions.length} ${body.status === 'answered' ? 'answered ' : 'not found'}  ${question.question}`)
  if (number < questions.length) await sleep(PAUSE_MS)
}
console.log(`\nSaved evals/runs/${file}. Next: npm run eval:mark`)
