import { inWords, isComparable, MEASURES, percent, score, tokensPerQuestion, type Result, type Run } from './log'

// Writes the dashboard as one HTML page. The site shows it at /accuracy, and npm run eval:report saves a copy.

const SITE = 'https://arena-docs.vercel.app'
const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)
const when = (run: Run) => new Date(run.startedAt).toLocaleDateString('en-US', { dateStyle: 'medium' })

// One small line per measure, always on a 0 to 100 scale so a small change does not look large.
function trend(values: number[]): string {
  if (values.length < 2) return ''
  const points = values.map((value, i) => [6 + (i * 208) / (values.length - 1), 46 - value * 0.4])
  return `<svg class="trend" viewBox="0 0 256 52" role="img" aria-label="Earlier runs: ${values.map((v) => `${v}%`).join(', ')}">
<path class="grid" d="M0 6H220M0 46H220"/><text x="226" y="10">100%</text><text x="226" y="50">0%</text><polyline points="${points.map((p) => p.map((n) => n.toFixed(1)).join()).join(' ')}"/>
${points.map(([x, y], i) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"><title>${values[i]}%</title></circle>`).join('')}</svg>`
}

type Outcome = { label: string; icon: string; bad: boolean }
export function outcome(result: Result): Outcome {
  if (result.status === 'not_found') {
    return result.answerable ? { label: 'Missed', icon: '○', bad: true } : { label: 'Declined correctly', icon: '✓', bad: false }
  }
  if (!result.answerable) return { label: 'Answered without a source in the docs', icon: '✕', bad: true }
  if (result.mark === 'correct') {
    return result.supported?.includes(false) ? { label: 'Correct, but with a link that does not back it up', icon: '!', bad: true } : { label: 'Correct', icon: '✓', bad: false }
  }
  return result.mark === 'partly' ? { label: 'Partly correct', icon: '½', bad: true } : { label: 'Wrong', icon: '✕', bad: true }
}

function row(result: Result): string {
  const { label, icon, bad } = outcome(result)
  const links = result.sources.map(
    (url, i) => `<li><a href="${SITE}${escape(url)}">${escape(url)}</a>${result.supported?.[i] === false ? ' <b>does not back it up</b>' : ''}</li>`,
  )
  return `<article><h3>${escape(result.question)}</h3><p class="${bad ? 'bad' : 'good'}"><span aria-hidden="true">${icon}</span> ${label}</p>
<dl><dt>Expected</dt><dd>${escape(result.expected ?? 'Not found in these docs')}</dd><dt>Assistant</dt><dd class="answer">${escape(result.answer || 'Not found in these docs')}</dd></dl>
${links.length ? `<ol>${links.join('')}</ol>` : ''}</article>`
}

export function report(runs: Run[]): string {
  const run = runs[runs.length - 1]
  const scores = score(run.results)
  const same = runs.filter((other) => isComparable(other, run))
  const before = same.length > 1 ? score(same[same.length - 2].results) : null

  const tiles = MEASURES.map(({ key, name, meaning }) => {
    const now = percent(scores[key])
    const last = before && percent(before[key])
    const change = now === null || last === null ? '' : now === last ? 'Same as the last run' : `${now > last ? 'Up' : 'Down'} ${Math.abs(now - last)} points since the last run`
    const history = same.map((other) => percent(score(other.results)[key])).filter((value) => value !== null)
    return `<section class="tile"><h2>${name}</h2><p class="value">${now === null ? 'None' : `${scores[key].got} of ${scores[key].of}`}</p>
<p>${now === null ? 'Nothing to score' : `${now}%`}</p><p class="meaning">${meaning}</p>${trend(history)}${change ? `<p class="change">${change}</p>` : ''}</section>`
  }).join('\n')

  // The free plan's daily token limit. Keep it in step with "Limits and cost" in docs/docs-assistant.md.
  const DAILY_TOKENS = 200_000
  const tokens = tokensPerQuestion(run.results)
  const quota = tokens
    ? `<p class="quota">Quota use: each question took ${tokens.total.toLocaleString('en-US')} tokens on average (${tokens.prompt.toLocaleString('en-US')} sent, ${tokens.answer.toLocaleString('en-US')} in the answer), so the free plan's limit of ${DAILY_TOKENS.toLocaleString('en-US')} tokens a day covers about ${Math.floor(DAILY_TOKENS / tokens.total).toLocaleString('en-US')} questions. A starter button's answer uses tokens the first time only: after that it comes from a cache.</p>`
    : ''

  const writers = new Map<string, number>()
  for (const { from } of run.results) writers.set(from, (writers.get(from) ?? 0) + 1)
  const fix = run.results.filter((result) => outcome(result).bad)
  const fine = run.results.filter((result) => !fix.includes(result))
  const history = [...runs].reverse().map((other) => {
    const values = score(other.results)
    return `<tr><th scope="row">${when(other)}</th>${MEASURES.map(({ key }) => `<td>${inWords(values[key])}</td>`).join('')}<td>${tokensPerQuestion(other.results)?.total.toLocaleString('en-US') ?? 'Not recorded'}</td><td>${escape(other.model)}</td><td>${escape(other.code)}</td><td>${isComparable(other, run) ? 'Same' : 'Different'}</td></tr>`
  })

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Docs assistant accuracy</title><meta name="description" content="How often the Arena docs assistant answers correctly, with every question, answer and source."><meta property="og:title" content="Docs assistant accuracy"><meta property="og:description" content="Every test question, answer and source, scored against the docs.">
<style>
:root{color-scheme:light dark;--bg:#fff;--fg:#16181d;--muted:#5b6270;--line:#e3e6ec;--accent:#4f5bd5;--bad:#b42318;--good:#146c43}
@media(prefers-color-scheme:dark){:root{--bg:#0f1115;--fg:#e8eaf0;--muted:#9aa1b2;--line:#262a33;--accent:#7d88ff;--bad:#ff9b8f;--good:#7bd7a6}}
*{box-sizing:border-box}body{margin:0 auto;max-width:1080px;padding:40px 24px 80px;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,sans-serif}
h1{font-size:30px;line-height:1.2;margin:0 0 8px}h2{font-size:22px;margin:48px 0 12px}p{margin:0}a{color:var(--accent)}.lead,.quota{color:var(--muted);max-width:75ch}.quota{margin-top:16px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:32px;margin-top:32px;padding:24px 0;border-block:1px solid var(--line)}
.tile{display:flex;flex-direction:column}.tile h2{font-size:16px;margin:0}.value{font-size:34px;font-weight:650;line-height:1.3}.meaning,.change{color:var(--muted);font-size:14px}.meaning{margin:6px 0 12px}
.trend{width:100%;max-width:256px;margin-top:auto;overflow:visible}.trend polyline{fill:none;stroke:var(--accent);stroke-width:2}.trend circle{fill:var(--accent);stroke:var(--bg);stroke-width:2}.trend text{fill:var(--muted);font-size:12px}.grid{stroke:var(--line)}
article{padding:20px 0;border-bottom:1px solid var(--line)}article h3{font-size:17px;margin:0}.bad{color:var(--bad);font-weight:600}.good{color:var(--good);font-weight:600}
dl{display:grid;grid-template-columns:90px 1fr;gap:6px 16px;margin:10px 0}dt{color:var(--muted)}dd{margin:0;overflow-wrap:anywhere;max-width:75ch}.answer{white-space:pre-wrap}ol{margin:0;padding-left:106px;overflow-wrap:anywhere}
summary{cursor:pointer;font-size:22px;font-weight:700;margin-top:48px}.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:14px}th,td{text-align:left;padding:10px 16px 10px 0;border-bottom:1px solid var(--line);white-space:nowrap;font-variant-numeric:tabular-nums}
@media(max-width:560px){dl{grid-template-columns:1fr}dt{margin-top:6px}ol{padding-left:20px}}
</style></head><body>
<h1>Docs assistant accuracy</h1>
<p class="lead">How often the <a href="${SITE}/docs/api/purchases">Arena docs assistant</a> is right. It was asked ${run.results.length} questions on ${when(run)}, and each answer was compared with the docs. Questions by ${[...writers].map(([name, count]) => (writers.size > 1 ? `${escape(name)} (${count})` : escape(name))).join(', ')}. Marked by ${escape(run.markedBy ?? 'an unnamed person')}.</p>
<div class="tiles">${tiles}</div>
${quota}
<h2>Not fully correct (${fix.length})</h2>
${fix.length ? fix.map(row).join('\n') : '<p>Every answer was correct, and every link backed it up.</p>'}
<details><summary>Fully correct (${fine.length})</summary>${fine.map(row).join('\n')}</details>
<h2>All runs</h2>
<div class="scroll"><table><thead><tr><th scope="col">Date</th>${MEASURES.map(({ name }) => `<th scope="col">${name}</th>`).join('')}<th scope="col">Tokens per question</th><th scope="col">Model</th><th scope="col">Code</th><th scope="col">Questions</th></tr></thead><tbody>${history.join('')}</tbody></table></div>
</body></html>
`
}
