import { spawn } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { Ajv } from 'ajv'
import { type AgentRequest, type AgentResult, type Backend, BackendError } from '../backend.ts'

type ResultEvent = {
  type: 'result'
  is_error: boolean
  result: string
  structured_output?: unknown
  total_cost_usd: number
  usage: { input_tokens: number; output_tokens: number }
  modelUsage: Record<string, unknown>
}

const ajv = new Ajv({ strict: false, validateFormats: false })

const buildArgs = (request: AgentRequest) => [
  '-p',
  '--output-format',
  'stream-json',
  '--verbose',
  '--permission-mode',
  'acceptEdits',
  '--no-session-persistence',
  '--disallowedTools',
  'Workflow',
  'ScheduleWakeup',
  'CronCreate',
  'CronDelete',
  'RemoteTrigger',
  ...(request.schema ? ['--json-schema', JSON.stringify(request.schema)] : []),
  ...(request.model ? ['--model', request.model] : []),
  ...(request.effort ? ['--effort', request.effort] : []),
  ...(request.agentType ? ['--agent', request.agentType] : []),
]

const findResult = (stdout: string) =>
  stdout
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line))
    .find((event): event is ResultEvent => event.type === 'result')

export class ClaudeCliBackend implements Backend {
  readonly name = 'claude-cli'
  readonly maxConcurrency = 6

  run(request: AgentRequest): Promise<AgentResult> {
    return new Promise((resolve, reject) => {
      const child = spawn('claude', buildArgs(request), { cwd: request.cwd, stdio: ['pipe', 'pipe', 'pipe'] })
      let stdout = ''
      let stderr = ''
      child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
        stdout += chunk
        if (request.transcriptPath) appendFileSync(request.transcriptPath, chunk)
      })
      child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
        stderr += chunk
      })
      child.on('error', (error) => reject(new BackendError('error', `claude -p could not start: ${error.message}`)))
      child.on('close', (code) => {
        const result = code === 0 ? findResult(stdout) : undefined
        if (!result || result.is_error) {
          reject(new BackendError('error', `claude -p failed with exit code ${code}: ${stderr.trim()}`))
          return
        }
        if (request.schema && !ajv.validate(request.schema, result.structured_output)) {
          reject(new BackendError('schema-mismatch', `claude -p output does not match the schema: ${ajv.errorsText()}`))
          return
        }
        resolve({
          output: request.schema ? result.structured_output : result.result,
          usage: {
            inputTokens: result.usage.input_tokens,
            outputTokens: result.usage.output_tokens,
            costUsd: result.total_cost_usd,
          },
          model: Object.keys(result.modelUsage)[0],
        })
      })
      child.stdin.end(request.prompt)
    })
  }
}
