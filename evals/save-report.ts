import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DIR, isComplete, leftToMark, loadRun, markedRuns, runFiles } from './log'
import { report } from './report'

// Saves the dashboard as a file, so you can see a run before you publish it: npm run eval:report

for (const file of runFiles()) {
  const run = loadRun(file)
  if (!isComplete(run)) console.log(`Left out ${file}: it stopped at ${run.results.length} of ${run.questions} questions.`)
  else if (leftToMark(run)) console.log(`Left out ${file}: ${leftToMark(run)} answers still need a mark. Run npm run eval:mark ${file}`)
}
const runs = markedRuns()
if (!runs.length) {
  console.error('There is no marked run to show yet.')
  process.exit(1)
}
writeFileSync(join(DIR, 'report.html'), report(runs))
console.log('Saved evals/report.html. Open it in a browser.')
