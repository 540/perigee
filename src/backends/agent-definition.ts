import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { claudeConfigDir, installedPlugins } from '../loader/resolve-workflow.ts'

type Frontmatter = Record<string, string | string[]>

const STRUCTURED_OUTPUT = 'StructuredOutput'
const LIST_KEYS = ['tools', 'disallowedTools']

const agentFiles = (agentType: string, cwd: string) => {
  const [plugin, name] = agentType.includes(':') ? agentType.split(':') : [undefined, agentType]
  if (plugin) {
    return installedPlugins(cwd)
      .filter((installed) => installed.name === plugin)
      .map(({ installPath }) => join(installPath, 'agents', `${name}.md`))
  }
  return [join(cwd, '.claude', 'agents', `${name}.md`), join(claudeConfigDir(), 'agents', `${name}.md`)]
}

const parseFrontmatter = (lines: string[]) => {
  const fields: Frontmatter = {}
  let listKey: string | undefined
  for (const line of lines) {
    const item = line.match(/^\s+-\s+(.*)$/)
    if (item && listKey) {
      ;(fields[listKey] as string[]).push(item[1].trim())
      continue
    }
    const field = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/)
    if (!field) continue
    const [, key, value] = field
    listKey = value === '' ? key : undefined
    fields[key] = value === '' ? [] : value
  }
  for (const key of LIST_KEYS) {
    const value = fields[key]
    if (typeof value !== 'string') continue
    // YAML writes a list on one line as a flow sequence, [Read, Grep], or as plain comma-separated text.
    const flow = value.match(/^\[(.*)\]$/)
    const items = flow ? flow[1] : value
    fields[key] = items
      .split(',')
      .map((tool) => tool.trim().replace(/^(['"])(.*)\1$/, '$2'))
      .filter((tool) => tool !== '')
  }
  return fields
}

const parseAgent = (text: string) => {
  const lines = text.split(/\r?\n/)
  if (lines[0].trim() !== '---') return undefined
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === '---')
  if (end === -1) return undefined
  return {
    fields: parseFrontmatter(lines.slice(1, end)),
    prompt: lines
      .slice(end + 1)
      .join('\n')
      .trim(),
  }
}

const readAgent = (agentType: string, cwd: string) => {
  const file = agentFiles(agentType, cwd).find((path) => existsSync(path))
  return file ? parseAgent(readFileSync(file, 'utf8')) : undefined
}

export const agentInstructions = (agentType: string, cwd: string) => readAgent(agentType, cwd)?.prompt

export const agentsWithStructuredOutput = (agentType: string, cwd: string) => {
  const agent = readAgent(agentType, cwd)
  const tools = agent?.fields.tools
  if (!agent || !Array.isArray(tools) || tools.includes(STRUCTURED_OUTPUT)) return undefined
  const { name: _name, ...fields } = agent.fields
  return JSON.stringify({
    [agentType]: { ...fields, tools: [...tools, STRUCTURED_OUTPUT], prompt: agent.prompt },
  })
}
