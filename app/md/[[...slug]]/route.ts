import { routes, toMarkdown } from '../../../lib/markdown'

// The Markdown copy of each page, built with the site. next.config.mjs maps /docs/x.md to /md/docs/x.
export const dynamic = 'force-static'
export const dynamicParams = false

export function generateStaticParams() {
  return routes.map((route) => ({ slug: route.split('/').filter(Boolean) }))
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params
  return new Response(toMarkdown(`/${slug.join('/')}`), {
    headers: { 'content-type': 'text/markdown; charset=utf-8' },
  })
}
