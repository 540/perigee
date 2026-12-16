import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { type ExportNamedDeclaration, type Expression, type Position, parse, type VariableDeclarator } from 'acorn'

export type WorkflowMeta = Record<string, unknown>

export type LoadedWorkflow = {
  filename: string
  meta: WorkflowMeta
  body: string
  source: string
}

const literalValue = (node: Expression, filename: string): unknown => {
  switch (node.type) {
    case 'Literal':
      return node.value
    case 'TemplateLiteral':
      if (node.expressions.length === 0) return node.quasis[0].value.cooked
      break
    case 'ArrayExpression':
      return node.elements.map((element) => {
        if (!element || element.type === 'SpreadElement') throw new Error(`${filename}: meta must be a pure literal`)
        return literalValue(element, filename)
      })
    case 'ObjectExpression':
      return Object.fromEntries(
        node.properties.map((property) => {
          if (property.type !== 'Property' || property.computed || property.kind !== 'init') {
            throw new Error(`${filename}: meta must be a pure literal`)
          }
          const key = property.key.type === 'Identifier' ? property.key.name : literalValue(property.key, filename)
          return [key, literalValue(property.value as Expression, filename)]
        }),
      )
  }
  throw new Error(`${filename}: meta must be a pure literal`)
}

const isMetaDeclarator = (declarator: VariableDeclarator) =>
  declarator.id.type === 'Identifier' && declarator.id.name === 'meta'

const isMetaExport = (node: ExportNamedDeclaration) =>
  node.declaration?.type === 'VariableDeclaration' && node.declaration.declarations.some(isMetaDeclarator)

const parseProgram = (source: string, filename: string) => {
  try {
    return parse(source, { ecmaVersion: 'latest', sourceType: 'module', allowReturnOutsideFunction: true })
  } catch (error) {
    const { message, loc } = error as SyntaxError & { loc: Position }
    throw new SyntaxError(`${filename}:${loc.line}:${loc.column + 1}: ${message.replace(/ \(\d+:\d+\)$/, '')}`)
  }
}

const validateMeta = (value: unknown, filename: string): WorkflowMeta => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${filename}: meta must be an object literal`)
  }
  const meta = value as WorkflowMeta
  for (const field of ['name', 'description']) {
    if (typeof meta[field] !== 'string') throw new Error(`${filename}: meta.${field} is required and must be a string`)
  }
  if (meta.runtime === 'perigee') {
    throw new Error(
      `${filename}: meta.runtime 'perigee' (extended contract level) is not available yet in this version`,
    )
  }
  return meta
}

export const parseWorkflow = (source: string, filename: string): LoadedWorkflow => {
  const program = parseProgram(source, filename)
  const metaExport = program.body.find(
    (node): node is ExportNamedDeclaration => node.type === 'ExportNamedDeclaration' && isMetaExport(node),
  )
  const declaration = metaExport ? metaExport.declaration : null
  if (!metaExport || !declaration || declaration.type !== 'VariableDeclaration') {
    throw new Error(`${filename}: missing export const meta`)
  }
  const init = declaration.declarations.find(isMetaDeclarator)?.init
  if (!init) throw new Error(`${filename}: missing export const meta`)
  return {
    filename,
    meta: validateMeta(literalValue(init, filename), filename),
    body: source.slice(0, metaExport.start) + source.slice(declaration.start),
    source,
  }
}

export const loadWorkflow = async (path: string): Promise<LoadedWorkflow> => {
  const filename = resolve(path)
  return parseWorkflow(await readFile(filename, 'utf8'), filename)
}
