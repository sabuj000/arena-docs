// Realistic reader questions, and the section that answers each one. At least one listed URL must be retrieved.
// The second group avoids the words the docs use, because that is where keyword search is weakest.
// These were written before the ranking, so the ranking was not shaped around them.

export type Question = { ask: string; expect: string[]; page?: string }

export const sameWords: Question[] = [
  { ask: 'How do I authenticate?', expect: ['/docs/get-started/authentication', '/docs/get-started/authentication#key-types'] },
  { ask: 'What are the rate limits?', expect: ['/docs/api/conventions#rate-limits'] },
  { ask: 'How do I verify a webhook signature?', expect: ['/docs/webhooks#verify-the-signature'] },
  { ask: 'Which payment token makes a purchase fail in the sandbox?', expect: ['/docs/get-started/sandbox#test-payment-tokens'] },
  { ask: 'How do I refund a purchase?', expect: ['/docs/api/purchases#refund-a-purchase'] },
  { ask: 'What does match_not_startable mean?', expect: ['/docs/api/matches#start-a-match', '/docs/guides/ranked-match#handle-failures'] },
  { ask: 'How long are idempotency keys remembered?', expect: ['/docs/api/conventions#idempotency'] },
  { ask: 'What fields do I need to create a match?', expect: ['/docs/api/matches#create-a-match'] },
  { ask: 'How do I rotate a key?', expect: ['/docs/get-started/authentication#rotate-a-key'] },
  { ask: 'What is the maximum quantity I can grant?', expect: ['/docs/api/inventory#grant-an-item'] },
]

export const otherWords: Question[] = [
  { ask: 'Can a customer get their money back after three weeks?', expect: ['/docs/api/purchases#refund-a-purchase', '/docs/guides/items-and-purchases#refund-safely'] },
  { ask: 'My request timed out, is it OK to send it again?', expect: ['/docs/api/conventions#idempotency', '/docs/guides/errors-and-retries#3-retry-only-what-is-safe-to-retry', '/docs/guides/errors-and-retries#1-sort-errors-into-three-groups'] },
  { ask: 'Is it safe to put my secret in the game client?', expect: ['/docs/get-started/authentication#key-types', '/docs/guides/game-patterns#keep-the-game-server-in-charge', '/docs/sdks#make-a-first-request'] },
  { ask: 'How do I get the next batch of results?', expect: ['/docs/api/conventions#pagination', '/docs/sdks#pagination'] },
  { ask: 'How do I stop a game that already began?', expect: ['/docs/api/matches#cancel-a-match', '/docs/api/matches#end-a-match'] },
  { ask: 'What happens when two people have the same points?', expect: ['/docs/api/leaderboards#the-score-object', '/docs/guides/game-patterns#design-the-leaderboards'] },
  { ask: 'How do I wipe my test data?', expect: ['/docs/get-started/sandbox#reset-the-sandbox'] },
  { ask: 'What if my server is down when you send a notification?', expect: ['/docs/webhooks#retries'] },
  { ask: 'How do I give someone a free item?', expect: ['/docs/guides/items-and-purchases#grant-a-free-item', '/docs/api/inventory#grant-an-item'] },
  { ask: 'Can one person play without an opponent?', expect: ['/docs/guides/game-patterns#choose-a-pattern', '/docs/guides/game-patterns#checklist-for-a-new-game'] },
]

// Written after the first run and before the synonym list in retrieve.ts, to check that the list helps
// with questions it was not built from.
export const freshWords: Question[] = [
  { ask: 'How do I sign in to the API?', expect: ['/docs/get-started/authentication', '/docs/get-started/authentication#get-a-key', '/docs/get-started/authentication#key-types'] },
  { ask: 'Why am I being throttled?', expect: ['/docs/api/conventions#rate-limits'] },
  { ask: 'Can I change a user nickname?', expect: ['/docs/api/players#update-a-player'] },
  { ask: 'How do I make sure nobody is charged twice?', expect: ['/docs/api/purchases#create-a-purchase', '/docs/guides/errors-and-retries', '/docs/guides/errors-and-retries#2-send-an-idempotency-key-on-every-purchase', '/docs/api/conventions#idempotency'] },
  { ask: 'Where do I see who is winning?', expect: ['/docs/api/leaderboards#list-entries', '/docs/get-started/quickstart#3-read-the-rankings', '/docs/api/leaderboards#retrieve-a-player-entry', '/docs/api/leaderboards'] },
  { ask: 'How do I hand out a badge?', expect: ['/docs/api/achievements#unlock-an-achievement'] },
  { ask: 'Is there a library for JavaScript?', expect: ['/docs/sdks#typescript-sdk-demo', '/docs/sdks'] },
  { ask: 'How can I tell that a callback really came from Arena?', expect: ['/docs/webhooks#verify-the-signature'] },
  { ask: 'How many people can be in one game?', expect: ['/docs/guides/game-patterns#the-four-building-blocks', '/docs/api/matches#create-a-match', '/docs/api/matches#the-match-object', '/docs/guides/game-patterns#choose-a-pattern'] },
  { ask: 'How do I erase somebody from the system?', expect: ['/docs/api/players#delete-a-player'] },
]
