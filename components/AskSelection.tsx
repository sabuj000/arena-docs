'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { openAsk, pageTitle, type AskContext } from '../lib/assistant/context'
import { LIMITS } from '../lib/assistant/types'

type Found = { context: AskContext; top: number; left: number }

const WIDTH = 170

// Reads the highlighted text, if it is inside the documentation, and the heading above it.
function readSelection(path: string): Found | null {
  const selection = window.getSelection()
  const content = document.querySelector('main.content')
  if (!selection || selection.isCollapsed || selection.rangeCount === 0 || !content) return null
  const range = selection.getRangeAt(0)
  const text = selection.toString().replace(/\s+/g, ' ').trim()
  if (!content.contains(range.commonAncestorContainer) || text.length < LIMITS.minSelection) return null

  const heading = Array.from(content.querySelectorAll<HTMLElement>('h2[id], h3[id]'))
    .filter((item) => range.comparePoint(item, 0) <= 0)
    .pop()
  const box = range.getBoundingClientRect()
  // Below the text, because phones put their own copy menu above it.
  const below = Math.min(box.bottom + 8, window.innerHeight - 56)
  return {
    context: { path, section: heading?.id, sectionTitle: heading?.textContent ?? undefined, selection: text.slice(0, LIMITS.selection) },
    top: below + window.scrollY,
    left: Math.max(8, Math.min(box.left, document.documentElement.clientWidth - WIDTH - 8)) + window.scrollX,
  }
}

// The small action next to highlighted text. Alt+A does the same from the keyboard.
export function AskSelection() {
  const path = usePathname()
  const [found, setFound] = useState<Found | null>(null)
  const enabled = pageTitle(path) !== undefined

  useEffect(() => {
    setFound(null)
    if (!enabled) return
    let timer: ReturnType<typeof setTimeout>
    const update = () => {
      clearTimeout(timer)
      // Waits for the reader to finish dragging, and lets a tap on the button land before it goes away.
      timer = setTimeout(() => setFound(readSelection(path)), 250)
    }
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (!event.altKey || event.ctrlKey || event.metaKey || event.code !== 'KeyA' || /^(INPUT|TEXTAREA)$/.test(target.tagName)) return
      event.preventDefault()
      openAsk(readSelection(path)?.context ?? { path })
      setFound(null)
    }
    document.addEventListener('selectionchange', update)
    document.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('selectionchange', update)
      document.removeEventListener('keydown', onKey)
    }
  }, [path, enabled])

  return (
    <>
      {found ? (
        <button
          type="button"
          className="ask-button ask-selection"
          style={{ top: found.top, left: found.left }}
          aria-haspopup="dialog"
          aria-keyshortcuts="Alt+A"
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => {
            openAsk(found.context)
            setFound(null)
          }}
        >
          Ask about selection
        </button>
      ) : null}
      <span className="sr-only" aria-live="polite">
        {found ? 'Press Alt+A to ask about the selected text.' : ''}
      </span>
    </>
  )
}
