'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { onOpenAsk, pageTitle, type AskContext } from '../lib/assistant/context'
import { LIMITS, type AskError, type AskReply, type ChatMessage, type Source } from '../lib/assistant/types'
import { OPEN_EVENT } from '../lib/search'
import { AskAnswer, sourceName } from './AskAnswer'

// The assistant panel. There is one, in the root layout, so a conversation survives moving between pages.
// It is kept in memory only and is gone after a reload.

type Turn = {
  id: number
  question: string
  context: AskContext
  state: 'loading' | 'done' | 'failed'
  reply?: AskReply
  failure?: AskError
}

// From this width the panel sits beside the page. Below it, the panel covers the page.
const WIDE = '(min-width: 1200px)'

const contextName = ({ path, sectionTitle }: AskContext) =>
  sectionTitle ? `${pageTitle(path)} › ${sectionTitle}` : (pageTitle(path) ?? '')

function waitText(seconds?: number): string {
  if (!seconds) return 'Try again later.'
  if (seconds < 90) return `Try again in ${seconds} seconds.`
  if (seconds < 5400) return `Try again in ${Math.ceil(seconds / 60)} minutes.`
  return `Try again in about ${Math.round(seconds / 3600)} hours.`
}

function failureText({ error }: AskError): string {
  if (error.code === 'busy' || error.code === 'too_many_requests') return `${error.message} ${waitText(error.retryAfter)}`
  if (error.code === 'unavailable') return `${error.message} Check your connection and try again.`
  return error.message
}

// The last few questions and answers, so a follow-up makes sense to the server.
function historyOf(turns: Turn[]): ChatMessage[] {
  return turns
    .filter((turn) => turn.state === 'done')
    .slice(-LIMITS.messages / 2)
    .flatMap(({ question, reply }) => [
      { role: 'user' as const, content: question },
      {
        role: 'assistant' as const,
        content: reply?.status === 'answered' ? reply.answer.replace(/ ?\[\d+\]/g, '').slice(0, LIMITS.message) : 'Not found in these docs.',
      },
    ])
}

function SourceList({ title, sources, onFollow }: { title: string; sources: Source[]; onFollow: () => void }) {
  if (sources.length === 0) return null
  return (
    <div className="ask-sources">
      <p>{title}</p>
      <ol>
        {sources.map((source) => (
          <li key={source.url}>
            <Link href={source.url} onClick={onFollow}>
              {sourceName(source)}
            </Link>
          </li>
        ))}
      </ol>
    </div>
  )
}

export function AskPanel() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [wide, setWide] = useState(true)
  const [context, setContext] = useState<AskContext | null>(null)
  const [turns, setTurns] = useState<Turn[]>([])
  const [question, setQuestion] = useState('')
  const [configured, setConfigured] = useState<boolean | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const request = useRef<AbortController | null>(null)
  const nextId = useRef(1)
  const loading = turns.some((turn) => turn.state === 'loading')

  useEffect(
    () =>
      onOpenAsk((next) => {
        const active = document.activeElement
        if (active instanceof HTMLElement && !dialog.current?.contains(active)) opener.current = active
        setContext(next)
        setOpen(true)
        // A second click while the panel is open moves the reader back to it.
        input.current?.focus()
      }),
    [],
  )

  useEffect(() => {
    const query = window.matchMedia(WIDE)
    const update = () => setWide(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  // Beside the page it is a plain dialog. Over the page it is modal, so the browser keeps focus inside it.
  useEffect(() => {
    const panel = dialog.current
    if (!open || !panel) return
    if (wide) panel.show()
    else panel.showModal()
    const touch = window.matchMedia('(pointer: coarse)').matches
    // On a phone, focusing the field would open the keyboard over the panel.
    if (touch || !input.current) title.current?.focus()
    else input.current.focus()
    const root = document.documentElement
    root.classList.add(wide ? 'ask-beside' : 'ask-over')
    return () => {
      root.classList.remove('ask-beside', 'ask-over')
      panel.close()
    }
  }, [open, wide])

  // The site search opens with "/" and Ctrl or Cmd plus K. It would be hidden behind the modal panel.
  useEffect(() => {
    if (!open || wide) return
    const stop = (event: KeyboardEvent) => {
      if (event.key === '/' || event.key.toLowerCase() === 'k') event.stopPropagation()
    }
    const panel = dialog.current
    panel?.addEventListener('keydown', stop)
    return () => panel?.removeEventListener('keydown', stop)
  }, [open, wide])

  // Asks the server once whether the assistant is set up.
  useEffect(() => {
    if (!open || configured !== null) return
    fetch('/api/ask')
      .then((response) => response.json())
      .then((data: { configured?: boolean }) => setConfigured(data.configured !== false))
      .catch(() => setConfigured(true)) // The first question will show the real problem.
  }, [open, configured])

  // Follow the reader to another page.
  useEffect(() => {
    if (pageTitle(pathname)) setContext((current) => (current && current.path !== pathname ? { path: pathname } : current))
  }, [pathname])

  // Keeps the newest question at the top, both when it is sent and when its answer arrives.
  useEffect(() => {
    log.current?.querySelector('.ask-turn:last-child')?.scrollIntoView({ block: 'start' })
  }, [turns.length, loading])

  const close = useCallback(() => {
    setOpen(false)
    const back = opener.current?.isConnected ? opener.current : document.querySelector<HTMLElement>('.ask-page button')
    // Wait for the dialog to close, or the browser keeps focus inside it.
    requestAnimationFrame(() => back?.focus({ preventScroll: true }))
  }, [])

  // On a narrow screen the panel covers the page the link points to.
  const onFollow = useCallback(() => {
    if (!wide) setOpen(false)
  }, [wide])

  function startAgain() {
    request.current?.abort()
    setTurns([])
    setQuestion('')
    input.current?.focus()
  }

  async function send(text: string, about: AskContext, earlier: Turn[]) {
    const id = nextId.current++
    const controller = new AbortController()
    request.current = controller
    setTurns([...earlier, { id, question: text, context: about, state: 'loading' }])
    const finish = (result: Partial<Turn>) => {
      if (!controller.signal.aborted) setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, ...result } : turn)))
    }
    try {
      const response = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          question: text,
          path: about.path,
          section: about.section,
          selection: about.selection,
          history: historyOf(earlier),
        }),
      })
      const data = (await response.json()) as AskReply | AskError
      if ('error' in data) {
        if (data.error.code === 'not_configured') setConfigured(false)
        finish({ state: 'failed', failure: data })
      } else finish({ state: 'done', reply: data })
    } catch {
      finish({ state: 'failed', failure: { error: { code: 'unavailable', message: 'The assistant could not answer.' } } })
    }
  }

  function ask(text: string) {
    const trimmed = text.trim()
    if (!trimmed || loading || !context) return
    setQuestion('')
    void send(trimmed, context, turns)
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    ask(question)
  }

  function onInputKey(event: ReactKeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      ask(question)
    }
  }

  const starters = context?.selection
    ? ['Explain this in simple terms', 'When would I use this?']
    : context?.section
      ? ['Summarize this section', 'What can go wrong here?']
      : ['Summarize this page', 'What should I read next?']

  return (
    <dialog
      ref={dialog}
      className="ask-panel"
      aria-labelledby="ask-title"
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && wide) close()
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !wide) close()
      }}
    >
      <div className="ask-body">
        <header className="ask-header">
          <h2 id="ask-title" ref={title} tabIndex={-1}>
            Ask the docs
          </h2>
          {turns.length > 0 ? (
            <button type="button" className="ask-quiet" onClick={startAgain}>
              New conversation
            </button>
          ) : null}
          <button type="button" className="ask-quiet" onClick={close}>
            Close
          </button>
        </header>

        {context ? (
          <div className="ask-context">
            <p>
              <span className="ask-context-label">Asking about</span> {contextName(context)}
              {context.selection || context.section ? (
                <button type="button" className="ask-link" onClick={() => setContext({ path: context.path })}>
                  Use the whole page
                </button>
              ) : null}
            </p>
            {context.selection ? <blockquote>{context.selection}</blockquote> : null}
          </div>
        ) : null}

        <div className="ask-log" ref={log} role="log" aria-label="Conversation" tabIndex={0}>
          {configured === false ? (
            <div className="ask-empty">
              <p>
                <strong>The assistant is not set up on this site.</strong> You can still search the docs.
              </p>
              <button
                type="button"
                className="ask-button"
                onClick={() => {
                  setOpen(false)
                  requestAnimationFrame(() => window.dispatchEvent(new Event(OPEN_EVENT)))
                }}
              >
                Search the docs
              </button>
            </div>
          ) : turns.length === 0 ? (
            <div className="ask-empty">
              <p>Ask a question in your own words. Answers come only from the Arena docs and link to the sections they use.</p>
              <ul>
                {starters.map((starter) => (
                  <li key={starter}>
                    <button type="button" className="ask-button" onClick={() => ask(starter)}>
                      {starter}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            turns.map((turn, index) => (
              <article key={turn.id} className="ask-turn">
                <div className="ask-question">
                  <span className="sr-only">You asked: </span>
                  {turn.question}
                  {turn.context.selection ? <span className="ask-about">About “{turn.context.selection.slice(0, 80)}{turn.context.selection.length > 80 ? '…' : ''}”</span> : null}
                </div>
                {turn.state === 'loading' ? <p className="ask-status">Reading the docs…</p> : null}
                {turn.reply?.status === 'answered' ? (
                  <>
                    <AskAnswer text={turn.reply.answer} sources={turn.reply.sources} onFollow={onFollow} />
                    <SourceList title="Sources" sources={turn.reply.sources} onFollow={onFollow} />
                  </>
                ) : null}
                {turn.reply?.status === 'not_found' ? (
                  <>
                    <p className="ask-answer">
                      <strong>Not found in these docs.</strong> The Arena documentation does not answer this question.
                    </p>
                    <SourceList title="These pages may help" sources={turn.reply.suggestions} onFollow={onFollow} />
                  </>
                ) : null}
                {turn.failure ? (
                  <div className="ask-failure">
                    <p>{failureText(turn.failure)}</p>
                    {index === turns.length - 1 ? (
                      <button type="button" className="ask-button" onClick={() => void send(turn.question, turn.context, turns.slice(0, -1))}>
                        Try again
                      </button>
                    ) : null}
                    <SourceList title="These pages may help" sources={turn.failure.suggestions ?? []} onFollow={onFollow} />
                  </div>
                ) : null}
              </article>
            ))
          )}
        </div>

        {configured === false ? null : (
          <form className="ask-form" onSubmit={onSubmit}>
            <label htmlFor="ask-input">{turns.length ? 'Ask a follow-up' : 'Your question'}</label>
            <div className="ask-field">
              <textarea
                id="ask-input"
                ref={input}
                rows={2}
                maxLength={LIMITS.question}
                value={question}
                aria-describedby="ask-note"
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={onInputKey}
              />
              <button type="submit" className="ask-send" disabled={loading || !question.trim()}>
                Send
              </button>
            </div>
            <p id="ask-note">
              AI answers can be wrong, so check the sources. Questions are processed by Groq. Do not include secrets.
            </p>
          </form>
        )}
      </div>
    </dialog>
  )
}
