import { Ajv } from 'ajv'

// A new Ajv for each check: an instance keeps every schema it compiles and refuses a second schema with the same $id.
export const schemaProblem = (schema: object, value: unknown) => {
  const ajv = new Ajv({ strict: false, validateFormats: false })
  return ajv.validate(schema, value) ? undefined : ajv.errorsText()
}
