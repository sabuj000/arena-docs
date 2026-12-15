import createMDX from '@next/mdx'

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Treat .md and .mdx files in /app as pages
  pageExtensions: ['js', 'jsx', 'md', 'mdx', 'ts', 'tsx'],
  // The assistant reads the pages when a question arrives, so they must ship with its function.
  outputFileTracingIncludes: { '/api/ask': ['./app/page.mdx', './app/docs/**/page.mdx'] },
  // Every page also has a Markdown copy at its address plus .md, served by app/md.
  async rewrites() {
    return [
      { source: '/index.md', destination: '/md' },
      { source: '/docs/:path*.md', destination: '/md/docs/:path*' },
    ]
  },
}

const withMDX = createMDX({})

export default withMDX(nextConfig)
