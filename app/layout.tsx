import './globals.css'
import './docs.css'
import './code.css'
import './toc-search.css'
import './assistant.css'
import './responsive.css'
import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { AskPageButton } from '../components/AskPageButton'
import { AskPanel } from '../components/AskPanel'
import { AskSelection } from '../components/AskSelection'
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
            <AskPageButton />
            {children}
            <MarkdownLink />
          </main>
          <PageToc variant="aside" />
        </div>
        <SearchDialog />
        <AskSelection />
        <AskPanel />
      </body>
    </html>
  )
}
