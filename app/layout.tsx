import './globals.css'
import './docs.css'
import './code.css'
import './toc-search.css'
import './responsive.css'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { MarkdownLink } from '../components/MarkdownLink'
import { PageToc } from '../components/PageToc'
import { SearchDialog } from '../components/SearchDialog'
import { Sidebar } from '../components/Sidebar'

export const metadata: Metadata = {
  title: {
    default: 'Arena API documentation',
    template: '%s | Arena API',
  },
  description:
    'Documentation for Arena, a fictional gaming API created to demonstrate a docs-as-code workflow.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="shell">
          <Sidebar />
          <main className="content">
            <PageToc variant="inline" />
            {children}
            <MarkdownLink />
          </main>
          <PageToc variant="aside" />
        </div>
        <SearchDialog />
      </body>
    </html>
  )
}
