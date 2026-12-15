// Shared by the panel and the server. Keep it free of server code.

export const LIMITS = {
  question: 500,
  selection: 1500,
  minSelection: 3,
  messages: 6, // earlier messages sent with a question: three questions and three answers
  message: 1500,
  body: 20_000,
} as const

export type ChatMessage = { role: 'user' | 'assistant'; content: string }

export type AskRequest = {
  question: string
  path: string // the docs page the question is about
  section?: string // anchor of the section on that page
  selection?: string // the highlighted text
  history: ChatMessage[]
}

export type Source = { page: string; section: string; url: string }

export type AskReply =
  | { status: 'answered'; answer: string; sources: Source[] } // [1] in the answer is sources[0]
  | { status: 'not_found'; suggestions: Source[] }

export type ErrorCode = 'invalid_request' | 'not_configured' | 'too_many_requests' | 'busy' | 'unavailable'
export type AskError = { error: { code: ErrorCode; message: string; retryAfter?: number }; suggestions?: Source[] }
