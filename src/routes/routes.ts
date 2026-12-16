import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Ajv, type ErrorObject } from 'ajv'

export type AgentSelectors = { label?: string; phase?: string; model?: string; agentType?: string }

export type RouteRule = { match: AgentSelectors; backend?: string; model?: string; exec?: true }

export type Routes = { path: string; sections: Record<string, RouteRule[]> }

export type UnmatchedRule = { section: string; index: number; match: AgentSelectors }

const ALL_WORKFLOWS = '*'

const selector = { type: 'string', minLength: 1 }

const schemaFor = (backends: readonly string[]) => ({
  type: 'object',
  additionalProperties: {
    type: 'array',
    items: {
      type: 'object',
      additionalProperties: false,
      required: ['match'],
      anyOf: [{ required: ['backend'] }, { required: ['model'] }, { required: ['exec'] }],
      not: { required: ['exec'], anyOf: [{ required: ['backend'] }, { required: ['model'] }] },
      properties: {
        match: {
          type: 'object',
          additionalProperties: false,
          properties: { label: selector, phase: selector, model: selector, agentType: selector },
        },
        backend: { enum: backends },
        model: { type: 'string', minLength: 1 },
        exec: { const: true },
      },
    },
  },
})

const describeError = (error: ErrorObject) => {
  if (error.keyword === 'additionalProperties')
    return `unknown key ${error.instancePath}/${error.params.additionalProperty}`
  if (error.keyword === 'enum') return `${error.instancePath} must be one of ${error.params.allowedValues.join(', ')}`
  if (error.keyword === 'anyOf') return `${error.instancePath} must give backend, model or exec`
  if (error.keyword === 'not') return `${error.instancePath} must not give backend or model with exec`
  if (error.keyword === 'const') return `${error.instancePath} must be true`
  return `${error.instancePath || '/'} ${error.message}`
}

const relevantErrors = (errors: ErrorObject[]) =>
  errors.filter((error) => error.keyword !== 'required' || error.params.missingProperty === 'match')

export const routesPath = (flag: string | undefined, cwd: string, home: string) => {
  if (flag !== undefined) {
    const path = resolve(flag)
    if (!existsSync(path)) throw new Error(`routes file not found: ${path}`)
    return path
  }
  return [join(cwd, '.perigee', 'routes.json'), join(home, 'routes.json')].find((path) => existsSync(path))
}

const parse = (path: string): unknown => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    throw new Error(`invalid routes ${path}: ${(error as Error).message}`)
  }
}

export const loadRoutes = (
  { flag, cwd, home }: { flag?: string; cwd: string; home: string },
  backends: readonly string[],
): Routes | undefined => {
  const path = routesPath(flag, cwd, home)
  if (path === undefined) return undefined
  const file = parse(path)
  const validate = new Ajv({ allErrors: true }).compile<Record<string, RouteRule[]>>(schemaFor(backends))
  if (!validate(file))
    throw new Error(
      `invalid routes ${path}: ${relevantErrors(validate.errors ?? [])
        .map(describeError)
        .join('; ')}`,
    )
  return { path, sections: file }
}

const globPattern = (glob: string) =>
  new RegExp(
    `^${glob
      .split('*')
      .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
      .join('.*')}$`,
    's',
  )

const matches = (match: AgentSelectors, agent: AgentSelectors) =>
  Object.entries(match).every(([key, glob]) => {
    const value = agent[key as keyof AgentSelectors]
    return Boolean(value) && globPattern(glob).test(String(value))
  })

const sectionRules = (routes: Routes | undefined, section: string) =>
  routes && Object.hasOwn(routes.sections, section)
    ? routes.sections[section].map((rule, index) => ({ section, index, rule }))
    : []

export const workflowRouter = (routes: Routes | undefined, workflow: string) => {
  const rules = [
    ...sectionRules(routes, ALL_WORKFLOWS),
    ...(workflow === ALL_WORKFLOWS ? [] : sectionRules(routes, workflow)),
  ]
  const matched = new Set<(typeof rules)[number]>()
  return {
    route: (agent: AgentSelectors) => {
      const found = rules.filter(({ rule }) => matches(rule.match, agent))
      for (const entry of found) matched.add(entry)
      return found.at(-1)?.rule
    },
    unmatched: (): UnmatchedRule[] =>
      rules
        .filter((entry) => !matched.has(entry))
        .map(({ section, index, rule }) => ({ section, index, match: rule.match })),
  }
}
