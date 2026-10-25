import { loadWorkflow } from '../loader/load-workflow.ts'
import { findWorkflows } from '../loader/resolve-workflow.ts'

export const listWorkflows = async (repo: string) => {
  for (const { name, origin, path } of findWorkflows(repo)) {
    const { meta } = await loadWorkflow(path)
    const lines = [`${name}  [${origin}]`, `  description: ${meta.description}`]
    if (meta.whenToUse !== undefined) lines.push(`  whenToUse: ${meta.whenToUse}`)
    process.stdout.write(`${lines.join('\n')}\n`)
  }
}
