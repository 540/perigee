import type { Backend } from '../backends/backend.ts'
import { ExecBackend } from '../exec/exec-backend.ts'
import type { RouteRule } from '../routes/routes.ts'

export type BackendRoute = { backend: Backend; defaultModel?: string }

export type AgentRoute = { backend: Backend; model?: string }

export const routeAgent = (
  rule: RouteRule | undefined,
  callModel: string | undefined,
  defaultRoute: BackendRoute,
  backends: Record<string, BackendRoute>,
): AgentRoute => {
  if (rule?.exec) return { backend: new ExecBackend(`exec rule ${JSON.stringify(rule.match)}`) }
  const target = rule?.backend === undefined ? defaultRoute : backends[rule.backend]
  if (!target) throw new Error(`routes: backend ${rule?.backend} is not configured`)
  return { backend: target.backend, model: rule?.model || callModel || target.defaultModel }
}
