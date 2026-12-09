import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { nav } from './nav'
import { buildSnippets, type Json } from './snippets'

// Turns each MDX page into plain Markdown when the site builds. Server only.
// The custom components hold much of the API detail, so each one is written out as real Markdown.
// A component this file does not know fails the build.

export const BASE = 'https://arena-docs.vercel.app'

export const routes: string[] = ['/'].concat(nav.flatMap((group) => group.items.map((item) => item.href)))

export const markdownPath = (route: string) => (route === '/' ? '/index.md' : `${route}.md`)

type Row = { name: string; type: string; required?: boolean; desc: string }
type Cta = { label: string; href: string }

// Reads a JSX expression such as rows={[...]}. It is code from this repo, which MDX also runs at build time.
const evaluate = <T>(expression: string): T => new Function(`return (${expression})`)() as T

const attribute = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1] ?? ''
const cta = (tag: string, name: string) => {
  const match = new RegExp(`\\b${name}=\\{(\\{[^}]*\\})\\}`).exec(tag)
  if (!match) return ''
  const { label, href } = evaluate<Cta>(match[1])
  return `- [${label}](${href})\n`
}
const cell = (text: string) => text.replace(/\|/g, '\\|')

function paramTable(rows: Row[]): string {
  const body = rows.map(
    (row) => `| \`${row.name}\`${row.required ? ' (required)' : ''} | \`${cell(row.type)}\` | ${cell(row.desc)} |`,
  )
  return ['| Name | Type | Description |', '| --- | --- | --- |', ...body].join('\n')
}

function snippets(operation: string, body?: Json): string {
  return buildSnippets(operation, body)
    .map((snippet) => `\`\`\`${snippet.lang}\n${snippet.code}\n\`\`\``)
    .join('\n\n')
}

// Points links to other docs pages at their Markdown copies, so a reader stays in Markdown.
function absoluteLinks(text: string): string {
  return text.replace(/\]\((\/[^)#\s]*)(#[^)\s]*)?\)/g, (_match, path: string, anchor = '') => {
    const target = routes.includes(path) ? markdownPath(path) : path
    return `](${BASE}${target}${anchor})`
  })
}

export function toMarkdown(route: string, root: string = process.cwd()): string {
  const file = route === '/' ? 'app/page.mdx' : `app${route}/page.mdx`
  const source = readFileSync(join(root, file), 'utf8')

  const meta = /^export const metadata = (\{[\s\S]*?\n\})\n/m.exec(source)
  if (!meta) throw new Error(`Markdown: ${file} has no metadata`)
  const { title, description } = evaluate<{ title: string; description: string }>(meta[1])

  // Set code aside so that nothing inside it is rewritten.
  const code: string[] = []
  const keep = (block: string) => `\u0000${code.push(block) - 1}\u0000`

  let text = source
    .replace(meta[0], '')
    .replace(/^([ \t]*)```[\s\S]*?^\1```[ \t]*$/gm, keep)
    .replace(/`[^`\n]+`/g, keep)
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/<ParamTable\s+rows=\{(\[[\s\S]*?\])\}\s*\/>/g, (_m, rows: string) => paramTable(evaluate<Row[]>(rows)))
    .replace(/<Endpoint\s+method="([A-Z]+)"\s+path="([^"]+)"\s*\/>/g, '`$1 $2`')
    .replace(
      /<Snippets\s+operation="([^"]+)"(?:\s+body=\{(\{[\s\S]*?\})\})?\s*\/>/g,
      (_m, operation: string, body?: string) => snippets(operation, body ? evaluate<Json>(body) : undefined),
    )
    .replace(/<Hero\b[\s\S]*?\/>/g, (tag) =>
      [`## ${attribute(tag, 'title')}`, '', attribute(tag, 'subtitle'), '', cta(tag, 'primaryCta') + cta(tag, 'secondaryCta')].join('\n'),
    )
    .replace(/<Callout(?:\s+type="(\w+)")?\s*>([\s\S]*?)<\/Callout>/g, (_m, type = 'note', body: string) => {
      const lines = body.replace(/^[ \t]+/gm, '').trim().split('\n')
      lines[0] = `**${type[0].toUpperCase()}${type.slice(1)}:** ${lines[0]}`
      return lines.map((line) => `> ${line}`.trimEnd()).join('\n')
    })
    .replace(/[ \t]*<Card\s+title="([^"]*)"(?:\s+href="([^"]*)")?\s*>([\s\S]*?)<\/Card>/g, (_m, name: string, href: string, body: string) =>
      `- ${href ? `[${name}](${href})` : name}: ${body.replace(/\s+/g, ' ').trim()}`,
    )
    .replace(/<\/?(?:CardGroup|CodeGroup)[^>]*>\n?/g, '')

  const unknown = /<\/?[A-Z]\w*/.exec(text)
  if (unknown) throw new Error(`Markdown: ${file} uses ${unknown[0]}>, which lib/markdown.ts cannot convert`)

  text = absoluteLinks(text)
  // Put the code back. Code inside a quote keeps the quote marker on every line.
  const restore = (value: string): string =>
    value.replace(/^(.*?)\u0000(\d+)\u0000/gm, (_m, before: string, index: string) => {
      const block = code[Number(index)]
      return before + (before.startsWith('> ') ? block.replace(/\n/g, '\n> ') : block)
    })
  while (text.includes('\u0000')) text = restore(text)

  const body = text.replace(/\n{3,}/g, '\n\n').trim()
  const heading = body.startsWith('# ') ? '' : `# ${title}\n\n`
  return `<!-- Generated from ${BASE}${route} -->\n\n${heading}${
    heading ? `> ${description}\n\n` : ''
  }${body}\n`
}
