import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { routes, toMarkdown } from '../markdown'
import { slugifyText } from '../slug'
import { describeOperation } from './spec'

// Cuts every docs page into sections the assistant can search and cite. Server only.
// It starts from the Markdown copies, not the search index, because the index leaves out types,
// required flags, status codes and code samples, and readers ask about all of those.

export type Passage = {
  url: string // page path, with #anchor when the section has one
  path: string // page path
  page: string // page title
  section: string // heading text, empty for the page intro
  text: string // Markdown of the section, followed by the matching facts from the OpenAPI spec
}

// The headings that get an id on the site. The home page hero is a heading only in the Markdown copy.
function headingsWithIds(path: string, root: string): Set<string> {
  const file = path === '/' ? 'app/page.mdx' : `app${path}/page.mdx`
  const source = readFileSync(join(root, file), 'utf8').replace(/```[\s\S]*?```/g, '')
  return new Set([...source.matchAll(/^#{2,3} ([^`*[\]\n]+?)\s*$/gm)].map((match) => match[1]))
}

// Links become their text. The assistant cites sources by number and never writes links.
const dropLinks = (text: string) => text.replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1')

function pagePassages(path: string, root: string): Passage[] {
  const markdown = toMarkdown(path, root)
    .replace(/^<!--.*-->\n+/, '')
  const page = /^# (.+)$/m.exec(markdown)?.[1] ?? ''
  const linkable = headingsWithIds(path, root)
  const passages: Passage[] = []

  let section = ''
  let lines: string[] = []
  const flush = () => {
    const body = dropLinks(lines.join('\n')).trim()
    if (body) {
      const operation = /^`([A-Z]+) \/v1(\/[^`]+)`$/m.exec(body)
      const facts = operation ? describeOperation(operation[1], operation[2]) : ''
      passages.push({
        url: section ? `${path}#${slugifyText(section)}` : path,
        path,
        page,
        section,
        text: facts ? `${body}\n\n${facts}` : body,
      })
    }
    lines = []
  }

  let inCode = false
  for (const line of markdown.split('\n')) {
    if (line.startsWith('```')) inCode = !inCode
    const heading = inCode ? null : /^#{2,3} (.+?)\s*$/.exec(line)
    if (heading && linkable.has(heading[1])) {
      flush()
      section = heading[1]
    } else if (inCode || !line.startsWith('# ')) {
      lines.push(line)
    }
  }
  flush()
  return passages
}

let cached: Passage[] | null = null

export function loadPassages(root: string = process.cwd()): Passage[] {
  cached ??= routes.flatMap((path) => pagePassages(path, root))
  return cached
}
