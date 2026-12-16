import { createInterface } from 'node:readline/promises'
import { inWords, isComplete, leftToMark, loadRun, MEASURES, needsMark, needsSources, runFiles, saveRun, score, type Mark } from './log'

// Shows each answer beside the expected one and saves your marks in the run: npm run eval:mark
// Marks are saved as you go, so you can stop with Ctrl+C and carry on later.

const file = process.argv[2] ?? runFiles().at(-1)
if (!file) {
  console.error('There is no run to mark. Run npm run eval first.')
  process.exit(1)
}
const run = loadRun(file)
if (!isComplete(run)) console.log(`This run stopped at ${run.results.length} of ${run.questions} questions. Run npm run eval to finish it.`)

const terminal = createInterface({ input: process.stdin, output: process.stdout })
async function choose<T>(prompt: string, choices: Record<string, T>): Promise<T> {
  for (;;) {
    const key = (await terminal.question(prompt)).trim().toLowerCase()
    if (key in choices) return choices[key]
  }
}

const marks: Record<string, Mark> = { c: 'correct', p: 'partly', w: 'wrong' }
const total = leftToMark(run)
let done = 0
if (total && !run.markedBy) run.markedBy = (await terminal.question('Your name, so readers know who marked this run: ')).trim() || undefined
for (const result of run.results) {
  if (!needsMark(result) && !needsSources(result)) continue
  done += 1
  console.log(`\n${'-'.repeat(70)}\n${done} of ${total}. ${result.question}   (asked from ${result.page})`)
  console.log(`\nEXPECTED\n${result.expected ?? 'The docs do not answer this, so any answer counts as wrong.'}`)
  console.log(`\nANSWER\n${result.answer}\n`)
  if (needsMark(result)) {
    result.mark = await choose('Is the answer (c)orrect, (p)artly correct or (w)rong? ', marks)
    saveRun(file, run)
  }
  const supported: boolean[] = []
  for (const [i, source] of result.sources.entries()) {
    supported.push(await choose(`Does [${i + 1}] ${source} back it up? (y/n) `, { y: true, n: false }))
  }
  result.supported = supported
  saveRun(file, run)
}
terminal.close()

console.log(`\nScores for ${file}`)
const scores = score(run.results)
for (const { key, name } of MEASURES) console.log(`  ${name.padEnd(20)} ${inWords(scores[key])}`)
console.log('\nNext: npm run eval:report')
