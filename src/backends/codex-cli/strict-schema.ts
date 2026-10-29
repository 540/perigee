type Schema = Record<string, unknown>

const COMBINATORS = ['anyOf', 'oneOf', 'allOf']

const DEFINITIONS = ['$defs', 'definitions']

const isSchema = (value: unknown): value is Schema =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const nullable = (schema: unknown): Schema => ({ anyOf: [schema, { type: 'null' }] })

const requiredOf = (schema: Schema) => new Set(Array.isArray(schema.required) ? schema.required : [])

const constrainsParent = (branch: unknown) =>
  isSchema(branch) && !('type' in branch) && ('properties' in branch || 'required' in branch)

const mapSchemas = (schemas: Schema, convert: (schema: unknown, name: string) => unknown) =>
  Object.fromEntries(Object.entries(schemas).map(([name, schema]) => [name, convert(schema, name)]))

const strictCombinators = (schema: Schema): Schema =>
  Object.fromEntries(
    COMBINATORS.filter((key) => Array.isArray(schema[key]))
      .map((key) => [key, schema[key] as unknown[]] as const)
      .filter(([, branches]) => !branches.some(constrainsParent))
      .map(([key, branches]) => [key, branches.map(strictSchema)]),
  )

const strictDefinitions = (schema: Schema): Schema =>
  Object.fromEntries(
    DEFINITIONS.filter((key) => isSchema(schema[key])).map((key) => [
      key,
      mapSchemas(schema[key] as Schema, strictSchema),
    ]),
  )

export const strictSchema = (schema: unknown): unknown => {
  if (!isSchema(schema)) return schema
  const rest = Object.fromEntries(Object.entries(schema).filter(([key]) => !COMBINATORS.includes(key)))
  const strict = {
    ...rest,
    ...strictCombinators(schema),
    ...strictDefinitions(schema),
    ...('items' in schema ? { items: strictSchema(schema.items) } : {}),
  }
  if (!isSchema(schema.properties)) return strict
  const required = requiredOf(schema)
  const properties = mapSchemas(schema.properties, (property, name) =>
    required.has(name) ? strictSchema(property) : nullable(strictSchema(property)),
  )
  return { ...strict, properties, required: Object.keys(properties), additionalProperties: false }
}

const alternatives = (schema: Schema): Schema[] => [
  schema,
  ...COMBINATORS.flatMap((key) => (Array.isArray(schema[key]) ? schema[key] : []))
    .filter(isSchema)
    .flatMap(alternatives),
]

const anyOf = (schemas: unknown[]): Schema => ({ anyOf: schemas.filter(isSchema) })

export const withoutAddedNulls = (schema: unknown, value: unknown): unknown => {
  if (!isSchema(schema)) return value
  const schemas = alternatives(schema)
  if (Array.isArray(value)) return value.map((item) => withoutAddedNulls(anyOf(schemas.map((s) => s.items)), item))
  if (!isSchema(value)) return value
  const declaring = (name: string) => schemas.filter((s) => isSchema(s.properties) && Object.hasOwn(s.properties, name))
  const isAddedNull = (name: string, field: unknown) =>
    field === null && declaring(name).length > 0 && !declaring(name).some((s) => requiredOf(s).has(name))
  return Object.fromEntries(
    Object.entries(value)
      .filter(([name, field]) => !isAddedNull(name, field))
      .map(([name, field]) => [
        name,
        withoutAddedNulls(anyOf(declaring(name).map((s) => (s.properties as Schema)[name])), field),
      ]),
  )
}
