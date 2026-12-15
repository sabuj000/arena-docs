// Lets Node run the TypeScript files in lib/ and tests/ without a build step or a test framework.
// Next.js resolves "./nav" and JSON imports itself. Node needs the file extension and the JSON type.
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && context.parentURL) {
      const url = new URL(specifier, context.parentURL)
      if (url.pathname.endsWith('.json')) return { ...next(specifier, context), importAttributes: { type: 'json' } }
      if (!existsSync(fileURLToPath(url)) && existsSync(fileURLToPath(`${url}.ts`))) return next(`${specifier}.ts`, context)
    }
    return next(specifier, context)
  },
})
