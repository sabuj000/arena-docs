'use client'

import { usePathname } from 'next/navigation'
import { openAsk, pageTitle } from '../lib/assistant/context'

// Opens the assistant for the current page. Shown on documentation pages only.
export function AskPageButton() {
  const path = usePathname()
  if (!pageTitle(path)) return null
  return (
    <p className="ask-page">
      <button type="button" className="ask-button" aria-haspopup="dialog" onClick={() => openAsk({ path })}>
        Ask about this page
      </button>
    </p>
  )
}
