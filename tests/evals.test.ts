import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isComparable, leftToMark, loadQuestions, percent, score, type Result, type Run } from '../evals/log'
import { report } from '../evals/report'
import { loadPassages } from '../lib/assistant/passages'

const result = (extra: Partial<Result>): Result => ({
  from: 'test', page: '/docs/webhooks', question: 'Q?', answerable: true, status: 'answered', answer: 'A [1].', sources: ['/docs/webhooks'], supported: [true], ...extra,
})
const missed: Partial<Result> = { status: 'not_found', answer: '', sources: [], supported: undefined }
const results = [
  result({ question: 'a', mark: 'correct' }),
  result({ question: 'b', mark: 'partly', sources: ['/docs/webhooks', '/docs/sdks'], supported: [true, false] }),
  result({ question: 'c', ...missed }),
  result({ question: 'd', answerable: false, supported: [false] }),
  result({ question: 'e', answerable: false, ...missed }),
]
const run = (list: Result[]): Run => ({ startedAt: '2026-12-16T02:00:00Z', model: 'm', code: 'abc', questions: list.length, results: list })

test('every question has a real page, and an expected answer and section when the docs cover it', () => {
  const questions = loadQuestions()
  const passages = loadPassages()
  assert.equal(new Set(questions.map(({ page, question }) => page + question)).size, questions.length)
  for (const { from, page, question, answerable, expected, section } of questions) {
    assert.ok(from, question)
    assert.ok(passages.some((passage) => passage.path === page), `${question}: no page at ${page}`)
    if (answerable) assert.ok(expected && passages.some((passage) => passage.url === section), `${question}: needs an expected answer and a real section`)
  }
})

test('the four scores count what they say they count', () => {
  assert.deepEqual(score(results), {
    precision: { got: 1, of: 3 }, // a is right, b is only partly right, d should have been declined
    coverage: { got: 1, of: 3 }, // a, b and c could be answered
    citations: { got: 2, of: 4 },
    refusals: { got: 1, of: 2 },
  })
  assert.equal(percent({ got: 0, of: 0 }), null)
})

test('only answers need marking', () => {
  assert.equal(leftToMark(run(results)), 0)
  assert.equal(leftToMark(run([result({}), result({ ...missed }), result({ answerable: false, supported: undefined })])), 2)
})

test('runs with different questions are not compared', () => {
  assert.ok(isComparable(run(results), run([...results].reverse())))
  const html = report([run(results.slice(1)), run(results)])
  assert.ok(!html.includes('since the last run') && html.includes('Different'))
})

test('the dashboard shows answers as text, never as HTML', () => {
  const html = report([run([result({ mark: 'wrong', answer: '<img src=x onerror=alert(1)>' })])])
  assert.ok(!html.includes('<img') && html.includes('&lt;img'))
})
