import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// The question list, the saved runs and the four scores. A run holds test questions only, never a reader's.

export type Question = {
  from: string // who wrote it
  page: string // the page it is asked from
  question: string
  answerable: boolean // whether the docs contain the answer
  expected?: string // the answer to mark against
  section?: string // where that answer is
}

export type Mark = 'correct' | 'partly' | 'wrong'

export type Result = Question & {
  status: 'answered' | 'not_found'
  answer: string
  sources: string[]
  mark?: Mark
  supported?: boolean[] // for each source, whether it backs up the answer
  tokens?: { prompt: number; answer: number } // what the provider counted for this question
}

export type Run = { startedAt: string; model: string; code: string; questions: number; markedBy?: string; results: Result[] }

export const DIR = join(process.cwd(), 'evals')
const RUNS = join(DIR, 'runs')

export const loadQuestions = () => JSON.parse(readFileSync(join(DIR, 'questions.json'), 'utf8')) as Question[]

// Oldest first, because the file name starts with the date.
export const runFiles = () => (existsSync(RUNS) ? readdirSync(RUNS).filter((name) => name.endsWith('.json')).sort() : [])
export const loadRun = (file: string) => JSON.parse(readFileSync(join(RUNS, file), 'utf8')) as Run
export const saveRun = (file: string, run: Run) => writeFileSync(join(RUNS, file), `${JSON.stringify(run, null, 2)}\n`)

// "Not found" needs no marking, and neither does an answer to a question the docs do not cover: it is wrong.
export const needsMark = (result: Result) => result.status === 'answered' && result.answerable && !result.mark
export const needsSources = (result: Result) => result.status === 'answered' && result.supported?.length !== result.sources.length
export const leftToMark = (run: Run) => run.results.filter((result) => needsMark(result) || needsSources(result)).length
export const isComplete = (run: Run) => run.results.length === run.questions
export const markedRuns = () => runFiles().map(loadRun).filter((run) => isComplete(run) && leftToMark(run) === 0)

export type Score = { got: number; of: number }
export type Scores = { precision: Score; coverage: Score; citations: Score; refusals: Score }

export function score(results: Result[]): Scores {
  const answered = results.filter((result) => result.status === 'answered')
  const answerable = results.filter((result) => result.answerable)
  const others = results.filter((result) => !result.answerable)
  const correct = answerable.filter((result) => result.status === 'answered' && result.mark === 'correct').length
  const links = answered.flatMap((result) => result.supported ?? [])
  return {
    precision: { got: correct, of: answered.length },
    coverage: { got: correct, of: answerable.length },
    citations: { got: links.filter(Boolean).length, of: links.length },
    refusals: { got: others.filter((result) => result.status === 'not_found').length, of: others.length },
  }
}

// Average tokens per question, for runs that recorded them. The free plan allows 200,000 a day.
export function tokensPerQuestion(results: Result[]): { prompt: number; answer: number; total: number } | null {
  const counted = results.flatMap((result) => (result.tokens ? [result.tokens] : []))
  if (counted.length === 0) return null
  const average = (pick: (tokens: { prompt: number; answer: number }) => number) =>
    Math.round(counted.reduce((sum, tokens) => sum + pick(tokens), 0) / counted.length)
  const prompt = average((tokens) => tokens.prompt)
  const answer = average((tokens) => tokens.answer)
  return { prompt, answer, total: prompt + answer }
}

export const MEASURES: { key: keyof Scores; name: string; meaning: string }[] = [
  { key: 'precision', name: 'Answer precision', meaning: 'Of the answers it gave, how many were fully correct' },
  { key: 'coverage', name: 'Coverage', meaning: 'Of the questions the docs can answer, how many it got right' },
  { key: 'citations', name: 'Citation precision', meaning: 'Of the links it showed, how many back up the answer' },
  { key: 'refusals', name: 'Correct refusals', meaning: 'Of the questions the docs cannot answer, how many it declined' },
]

export const percent = ({ got, of }: Score) => (of ? Math.round((got / of) * 100) : null)
export const inWords = (value: Score) => (value.of ? `${value.got} of ${value.of} (${percent(value)}%)` : 'none to score')

// Two runs can be compared only if they asked the same questions.
const asked = (run: Run) => run.results.map((result) => `${result.page} ${result.question}`).sort().join('\n')
export const isComparable = (a: Run, b: Run) => asked(a) === asked(b)
