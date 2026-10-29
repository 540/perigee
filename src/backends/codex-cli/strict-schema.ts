type Schema = Record<string, unknown>

const isSchema = (value: unknown): value is Schema =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const nullable = (schema: Schema): Schema => ({ anyOf: [schema, { type: 'null' }] })

export const strictSchema = (schema: unknown): unknown => {
  if (Array.isArray(schema)) return schema.map(strictSchema)
  if (!isSchema(schema)) return schema
  const strict = Object.fromEntries(Object.entries(schema).map(([key, value]) => [key, strictSchema(value)]))
  if (!isSchema(schema.properties)) return strict
  const required = new Set(Array.isArray(schema.required) ? schema.required : [])
  const properties = Object.fromEntries(
    Object.entries(strict.properties as Schema).map(([name, property]) => [
      name,
      required.has(name) ? property : nullable(property as Schema),
    ]),
  )
  return { ...strict, properties, required: Object.keys(properties), additionalProperties: false }
}

export const withoutAddedNulls = (schema: unknown, value: unknown): unknown => {
  if (!isSchema(schema)) return value
  if (Array.isArray(value)) return value.map((item) => withoutAddedNulls(schema.items, item))
  if (!isSchema(value) || !isSchema(schema.properties)) return value
  const properties = schema.properties
  const required = new Set(Array.isArray(schema.required) ? schema.required : [])
  return Object.fromEntries(
    Object.entries(value)
      .filter(([name, field]) => !(field === null && name in properties && !required.has(name)))
      .map(([name, field]) => [name, withoutAddedNulls(properties[name], field)]),
  )
}
