# Arena API docs

A docs-as-code demo site for **Arena**, a fictional gaming API (players, matches, leaderboards, inventory, achievements and purchases). It contains no real product or company content. The API domain `api.arena.example` is reserved and does not exist.

Live site: https://arena-docs.vercel.app

**In short:** API docs, SDKs and examples drift apart, and nobody notices until a developer hits the gap. This demo keeps them tied together. The OpenAPI spec is the source of truth. CI checks the docs against it. A TypeScript SDK is generated from it ([arena-game](https://github.com/sabuj000/arena-game)). A sandbox that implements all 28 operations runs in the browser and is contract-tested against it. Nightly checks catch the copies falling behind. You can [send a request to the sandbox from your browser](https://sabuj000.github.io/Portfolio/arena-api.html). There is no hosted service and no usage data, so this shows the workflow, not outcomes.

## What this demo shows

Documentation treated as code, with an AI agent in the loop and checks that do not depend on trust.

1. **A request arrives** as a plain-language GitHub issue. See [#4](https://github.com/sabuj000/arena-docs/issues/4).
2. **An agent runs the `docs` skill** from [`docs-toolkit/`](docs-toolkit/). It reads the project profile, writes the page, and verifies claims against `openapi/arena.json`.
3. **A pull request opens** with a decision block: sources, what was verified, what is unverified, and a confidence score. See [#5](https://github.com/sabuj000/arena-docs/pull/5).
4. **A quality gate runs on every PR.** A person reviews and merges. The agent never merges its own work.
5. **The site redeploys** from `main` on Vercel, and `/llms.txt` and the Markdown copy of each page (`<page>.md`) update with it.

### The quality gate

| Check | What it catches |
|---|---|
| `npm run check:docs` | Pages missing from the nav, missing metadata, markdown tables, empty table descriptions, broken links and anchors |
| `npm run check:spec` | Docs that disagree with `openapi/arena.json`: endpoints, parameters, required flags, limits, enums, error codes, webhook events, JSON example keys |
| `npm run test:seeded` | Plants 15 known mistakes in a temporary copy of the docs and confirms the checker catches each one |
| Build | `next build` fails on broken MDX |

### What the numbers mean

The seeded test catches 15 of 15 planted mistakes. I wrote those mistakes, so this proves the checker works. It does not measure how accurate an AI reviewer is. The checker verifies tables, parameters, error codes and JSON examples. It does not read free prose for wrong claims, and the spec has no definitions for idempotency or rate limits, so those pages are checked for structure only.

## Stack

- Next.js (App Router) with `@next/mdx`. No docs framework.
- Pages are MDX files at `app/docs/**/page.mdx`.
- Reusable components in `components/`: `Callout`, `Card`, `CardGroup`, `CodeGroup`, `Endpoint`, `ParamTable`, `Hero`.
- The sidebar and `/llms.txt` are generated from `lib/nav.ts`.
- Every page has a Markdown copy at its address plus `.md`, built by `lib/markdown.ts`, and the spec is published at `/openapi.json`.
- `openapi/arena.json` is the source of truth for API behavior. It also holds one `x-example` per operation. The `<Snippets operation="POST /players" />` component builds the cURL, TypeScript, Python and PHP examples from it at build time, so the examples cannot drift from the spec.
- `docs-toolkit/` holds the agent skills, templates and the Arena project profile. `CLAUDE.md` tells an agent how to raise a docs PR.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. Run `npm run check` before you open a PR.

## Set up the docs assistant

Readers can ask about a page, a section or highlighted text. The assistant finds matching sections of these docs, sends them to a language model, and shows an answer with links to the sections it used.

1. Create a free key at [console.groq.com](https://console.groq.com). No payment card is needed, and the free plan stops at its limits instead of charging.
2. For local use, put the key in `.env.local`. Git ignores this file. Then restart `npm run dev`.

   ```bash
   GROQ_API_KEY=your_key
   ```

3. For the live site, add `GROQ_API_KEY` in the Vercel project under **Settings, Environment Variables**, then redeploy.

| Variable | Required | Default |
|---|---|---|
| `GROQ_API_KEY` | Yes | None |
| `ASSISTANT_MODEL` | No | `openai/gpt-oss-120b` |
| `ASSISTANT_FALLBACK_MODEL` | No | `openai/gpt-oss-20b`, used when the first model is busy |
| `ASSISTANT_BASE_URL` | No | `https://api.groq.com/openai/v1` |

**Without a key,** the site builds and works as before. The panel says the assistant is not set up and offers the site search.

### How it works

1. `lib/assistant/passages.ts` cuts the Markdown copy of each page into sections and adds the matching facts from `openapi/arena.json`.
2. `lib/assistant/retrieve.ts` ranks the sections with BM25 keyword search plus a short synonym list. There is no vector database.
3. `lib/assistant/provider.ts` calls the model. It is the only file that knows about Groq.
4. `lib/assistant/answer.ts` checks the citations. The model returns only source numbers, and the links come from the docs. An answer with no valid source is shown as "Not found in these docs".

### Limits

- A correct link does not prove that the sentence beside it is correct. The panel tells readers to check the sources.
- All visitors share the Groq free quota. Each visitor can ask about 4 questions a minute and 20 an hour. The count is kept in memory on each server instance, so it is approximate.
- Questions go to Groq. This site does not store or log them, and a conversation is gone after a reload.

`npm run test:assistant` tests the search, request checks, citations and error handling with a fake provider, so it needs no key. It is part of `npm run check` and needs Node.js 22.15 or later.

## Add a page

1. Create `app/docs/<section>/<slug>/page.mdx` with an `export const metadata` block.
2. Add the page to `lib/nav.ts`.
3. Use `ParamTable` for parameter and error tables. Markdown tables are not enabled.

## License

MIT
