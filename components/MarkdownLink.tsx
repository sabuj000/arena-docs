'use client'

import { usePathname } from 'next/navigation'
import { nav } from '../lib/nav'

// Footer link to the Markdown copy of the current page.
export function MarkdownLink() {
  const path = usePathname()
  const known = path === '/' || nav.some((group) => group.items.some((item) => item.href === path))
  if (!known) return null
  return (
    <p className="markdown-link">
      <a href={path === '/' ? '/index.md' : `${path}.md`}>View this page as Markdown</a>
    </p>
  )
}
