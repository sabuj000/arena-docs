import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nav } from '../lib/nav'
import { loadPassages } from '../lib/assistant/passages'
import { buildPassageIndex, passageForPrompt, retrieve } from '../lib/assistant/retrieve'
import { freshWords, onThePage, otherWords, sameWords, type Question } from './questions'

const passages = loadPassages()
const index = buildPassageIndex(passages)
const urls = (found: { url: string }[]) => found.map((passage) => passage.url)
const find = (url: string) => {
  const passage = passages.find((item) => item.url === url)
  assert.ok(passage, `no section at ${url}`)
  return passage
}

// Readers always ask from some page. Unless the question names its page, it is asked from an unrelated one.
const missed = (questions: Question[]) =>
  questions.filter(({ ask, expect, page = '/docs/changelog' }) => !urls(retrieve(index, { question: ask, path: page })).some((url) => expect.includes(url)))

test('every docs page has sections, and every section has its own URL', () => {
  for (const { href } of nav.flatMap((group) => group.items)) assert.ok(passages.some((passage) => passage.path === href), href)
  assert.equal(new Set(urls(passages)).size, passages.length)
})

test('every expected section in the question list exists', () => {
  for (const question of [...sameWords, ...otherWords, ...freshWords, ...onThePage]) question.expect.forEach(find)
})

test('questions that use the words of the docs always find their section', () => {
  assert.deepEqual(missed(sameWords).map((question) => question.ask), [])
})

test('questions in other words find their section at least 18 times in 20', () => {
  const misses = missed([...otherWords, ...freshWords])
  assert.ok(misses.length <= 2, misses.map((question) => question.ask).join('\n'))
})

test('questions about the page the reader is on find their section at least 10 times in 11', () => {
  const misses = missed(onThePage)
  assert.ok(misses.length <= 1, misses.map((question) => question.ask).join('\n'))
})

test('a follow-up keeps the subject of the earlier question', () => {
  const found = retrieve(index, { question: 'Which error codes can it return?', earlier: ['How do I refund a purchase?'], path: '/docs/changelog' })
  assert.ok(urls(found).includes('/docs/api/purchases#refund-a-purchase'))
})

test('a new subject in a follow-up still finds its own section', () => {
  const found = retrieve(index, { question: 'What are the rate limits?', earlier: ['How do I refund a purchase?'], path: '/docs/api/purchases' })
  assert.ok(urls(found).includes('/docs/api/conventions#rate-limits'))
})

test('a question about "this page" finds that page', () => {
  const found = retrieve(index, { question: 'What does this page cover?', path: '/docs/webhooks' })
  assert.ok(found.length > 0 && found.every((passage) => passage.path === '/docs/webhooks'))
})

test('a summary covers every section of the page', () => {
  for (const { href } of nav.flatMap((group) => group.items)) {
    const found = retrieve(index, { question: 'Summarize this page', path: href })
    assert.equal(found.length, passages.filter((passage) => passage.path === href).length, href)
  }
})

test('the section the reader highlighted comes first', () => {
  const found = retrieve(index, {
    question: 'What does this mean?',
    path: '/docs/webhooks',
    section: 'retries',
    selection: 'retries with exponential backoff',
  })
  assert.equal(found[0].url, '/docs/webhooks#retries')
})

test('endpoint sections carry the facts from the OpenAPI spec', () => {
  const { text } = find('/docs/api/inventory#grant-an-item')
  assert.match(text, /OpenAPI spec for POST \/v1\/players\/\{player_id\}\/inventory\/grants/)
  assert.match(text, /quantity \(integer, required, minimum 1, maximum 1000\)/)
  assert.match(text, /item_limit_reached \(422\)/)
})

test('one code example is sent, in the language the reader asked for', () => {
  const passage = find('/docs/api/purchases#create-a-purchase')
  const plain = passageForPrompt(passage, 'How do I create a purchase?')
  assert.match(plain, /```bash/)
  assert.doesNotMatch(plain, /```(?:python|php|ts)/)
  assert.match(passageForPrompt(passage, 'Show me this in Python'), /```python/)
})
