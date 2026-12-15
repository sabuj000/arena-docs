'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { openAsk, pageTitle } from '../lib/assistant/context'

// A heading with an Ask button. The button shows on touch screens only, where selecting text is fiddly.
export function SectionHeading({ level: Level, id, children }: { level: 'h2' | 'h3'; id?: string; children?: ReactNode }) {
  const path = usePathname()
  if (!id || !pageTitle(path)) return <Level id={id}>{children}</Level>
  const title = String(children)
  return (
    <div className="section-heading">
      <Level id={id}>{children}</Level>
      <button
        type="button"
        className="ask-button ask-section"
        aria-haspopup="dialog"
        aria-label={`Ask about the section ${title}`}
        onClick={() => openAsk({ path, section: id, sectionTitle: title })}
      >
        Ask
      </button>
    </div>
  )
}
