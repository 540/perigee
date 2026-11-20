import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join, resolve } from 'node:path'

export type WorkflowSource = { name: string; origin: string; path: string }

type InstalledPlugin = { scope: string; projectPath?: string; installPath: string }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export const claudeConfigDir = () => process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude')

const workflowsIn = (dir: string, origin: string, prefix: string): WorkflowSource[] =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((file) => file.endsWith('.mjs') && !file.endsWith('.test.mjs'))
        .map((file) => ({ name: `${prefix}${basename(file, '.mjs')}`, origin, path: join(dir, file) }))
    : []

export const installedPlugins = (repo: string) => {
  const registry = join(claudeConfigDir(), 'plugins', 'installed_plugins.json')
  if (!existsSync(registry)) return []
  const content: unknown = JSON.parse(readFileSync(registry, 'utf8'))
  const plugins = isRecord(content) ? content.plugins : undefined
  if (!isRecord(plugins)) return []
  return Object.entries(plugins).flatMap(([id, installs]) => {
    if (!Array.isArray(installs)) return []
    const install = installs
      .filter((entry): entry is InstalledPlugin => isRecord(entry) && typeof entry.installPath === 'string')
      .find(({ scope, projectPath }) => scope === 'user' || projectPath === repo)
    return install ? [{ name: id.split('@')[0], installPath: install.installPath }] : []
  })
}

const repoWorkflows = (repo: string) => workflowsIn(join(repo, '.claude', 'workflows'), 'repo', '')

const pluginWorkflows = (repo: string) =>
  installedPlugins(repo).flatMap(({ name, installPath }) =>
    workflowsIn(join(installPath, 'workflows'), name, `${name}:`),
  )

export const findWorkflows = (repo: string) => [...repoWorkflows(repo), ...pluginWorkflows(repo)]

const isPath = (requested: string) => requested.includes('/') || requested.endsWith('.mjs')

export const resolveWorkflow = (requested: string, repo: string): WorkflowSource => {
  if (isPath(requested)) {
    const path = resolve(requested)
    if (!existsSync(path)) throw new Error(`workflow not found: ${requested}`)
    return { name: requested, origin: 'path', path }
  }
  const inRepo = repoWorkflows(repo).find(({ name }) => name === requested)
  if (inRepo) return inRepo
  const candidates = pluginWorkflows(repo).filter(({ name }) =>
    requested.includes(':') ? name === requested : name.endsWith(`:${requested}`),
  )
  if (candidates.length === 0) throw new Error(`workflow not found: ${requested}`)
  if (candidates.length > 1) {
    throw new Error(`ambiguous workflow ${requested}: ${candidates.map(({ name }) => name).join(', ')}`)
  }
  return candidates[0]
}
