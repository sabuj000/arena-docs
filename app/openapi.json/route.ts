import spec from '../../openapi/arena.json'

// Publishes the spec the docs are checked against.
export const dynamic = 'force-static'

export function GET() {
  return Response.json(spec)
}
