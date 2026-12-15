import { nav } from '../nav'

// What the reader is asking about. The entry points send it and the panel listens for it.

export type AskContext = { path: string; section?: string; sectionTitle?: string; selection?: string }

const OPEN_ASK = 'arena-ask-open'

export const pageTitle = (path: string): string | undefined =>
  nav.flatMap((group) => group.items).find((item) => item.href === path)?.title

export function openAsk(context: AskContext) {
  window.dispatchEvent(new CustomEvent<AskContext>(OPEN_ASK, { detail: context }))
}

export function onOpenAsk(listener: (context: AskContext) => void): () => void {
  const handle = (event: Event) => listener((event as CustomEvent<AskContext>).detail)
  window.addEventListener(OPEN_ASK, handle)
  return () => window.removeEventListener(OPEN_ASK, handle)
}
