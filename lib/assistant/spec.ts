import spec from '../../openapi/arena.json'

// Writes the facts of one API operation from openapi/arena.json in a few short lines.
// They are added to the docs section for that endpoint, so an answer about limits, allowed values
// or response fields rests on the source of truth and still cites a page the reader can open.

type Schema = {
  $ref?: string
  type?: string | string[]
  enum?: unknown[]
  minimum?: number
  maximum?: number
  minLength?: number
  maxLength?: number
  minItems?: number
  maxItems?: number
  maxProperties?: number
  default?: unknown
  properties?: Record<string, Schema>
  required?: string[]
  items?: Schema
}
type Body = { content?: { 'application/json'?: { schema?: Schema } } }
type Operation = {
  parameters?: { name: string; in: string; required?: boolean; schema?: Schema }[]
  requestBody?: Body
  responses?: Record<string, Body>
  'x-error-codes'?: { code: string; status: number }[]
}

const PATHS = spec.paths as unknown as Record<string, Record<string, Operation>>
const SCHEMAS = spec.components.schemas as unknown as Record<string, Schema>

const resolve = (schema: Schema): Schema => (schema.$ref ? SCHEMAS[schema.$ref.split('/').pop() ?? ''] ?? {} : schema)

const LIMITS = ['minimum', 'maximum', 'minLength', 'maxLength', 'minItems', 'maxItems', 'maxProperties', 'default'] as const

function describeField(name: string, schema: Schema, required: boolean): string {
  const details = [String(schema.type ?? 'object'), required ? 'required' : 'optional']
  if (schema.enum) details.push(`one of ${schema.enum.join(', ')}`)
  for (const limit of LIMITS) if (schema[limit] !== undefined) details.push(`${limit} ${schema[limit]}`)
  return `${name} (${details.join(', ')})`
}

function describeFields(schema: Schema, prefix = ''): string[] {
  return Object.entries(schema.properties ?? {}).flatMap(([name, value]) => {
    const field = resolve(value)
    const own = describeField(prefix + name, field, schema.required?.includes(name) ?? false)
    return field.items ? [own, ...describeFields(resolve(field.items), `${prefix}${name}[].`)] : [own]
  })
}

export function describeOperation(method: string, path: string): string {
  const operation = PATHS[path]?.[method.toLowerCase()]
  if (!operation) return ''
  const lines = [`OpenAPI spec for ${method} /v1${path}:`]

  const parameters = (operation.parameters ?? []).map((parameter) =>
    describeField(`${parameter.name} in ${parameter.in}`, parameter.schema ?? {}, parameter.required ?? false),
  )
  if (parameters.length) lines.push(`Parameters: ${parameters.join('; ')}`)

  const body = describeFields(resolve(operation.requestBody?.content?.['application/json']?.schema ?? {}))
  if (body.length) lines.push(`Request body: ${body.join('; ')}`)

  for (const [status, response] of Object.entries(operation.responses ?? {})) {
    const fields = Object.keys(resolve(response.content?.['application/json']?.schema ?? {}).properties ?? {})
    lines.push(`Response ${status}${fields.length ? ` fields: ${fields.join(', ')}` : ''}`)
  }

  const errors = (operation['x-error-codes'] ?? []).map((error) => `${error.code} (${error.status})`)
  if (errors.length) lines.push(`Errors: ${errors.join(', ')}`)
  return lines.join('\n')
}
