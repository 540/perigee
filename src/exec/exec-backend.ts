import { spawn } from 'node:child_process'
import { type AgentRequest, type AgentResult, type Backend, BackendError, NO_TOKENS } from '../backends/backend.ts'
import { schemaProblem } from '../backends/structured-output.ts'
import { shellBlock } from './shell-block.ts'

const STDERR_TAIL_CHARS = 2000
const MAX_STDOUT_CHARS = 10_000_000

const NO_USAGE = { ...NO_TOKENS, turns: 0, toolCalls: {}, models: {} }

type Exit = { stdout: string; stderr: string; code: number | null; signal: NodeJS.Signals | null; overflow: boolean }

const runShell = (block: string, request: AgentRequest) =>
  new Promise<Exit>((resolve, reject) => {
    request.signal?.throwIfAborted()
    // Its own process group, so that a timeout or a stop also kills the commands that sh starts.
    const child = spawn('sh', ['-c', block], { cwd: request.cwd, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    let overflow = false
    const kill = () => {
      try {
        if (child.pid !== undefined) process.kill(-child.pid, 'SIGKILL')
      } catch {
        // The group already ended.
      }
    }
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      if (overflow) return
      stdout += chunk
      if (stdout.length <= MAX_STDOUT_CHARS) return
      overflow = true
      kill()
    })
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
      // Twice the tail, so that the tail stays whole after the trim of the white space at its end.
      stderr = (stderr + chunk).slice(-2 * STDERR_TAIL_CHARS)
    })
    request.signal?.addEventListener('abort', kill, { once: true })
    let startError: Error | undefined
    child.on('error', (error) => {
      startError = error
    })
    child.on('close', (code, signal) => {
      request.signal?.removeEventListener('abort', kill)
      if (startError) reject(new BackendError('spawn-failed', `sh could not start: ${startError.message}`))
      else if (request.signal?.aborted) reject(request.signal.reason)
      else resolve({ stdout, stderr, code, signal, overflow })
    })
  })

const withStderr = (message: string, stderr: string) => {
  const tail = stderr.trim().slice(-STDERR_TAIL_CHARS)
  return tail ? `${message}: ${tail}` : message
}

export class ExecBackend implements Backend {
  readonly name = 'exec'
  readonly maxConcurrency = Number.POSITIVE_INFINITY
  readonly #rule: string

  constructor(rule: string) {
    this.#rule = rule
  }

  async run(request: AgentRequest): Promise<AgentResult> {
    const block = shellBlock(request.prompt)
    if (block === undefined) throw new BackendError('error', `${this.#rule}: the prompt has no fenced sh or bash block`)
    const exit = await runShell(block, request)
    if (exit.overflow)
      throw new BackendError('error', `${this.#rule}: the sh block printed more than ${MAX_STDOUT_CHARS} characters`)
    if (exit.code !== 0) {
      const ending = exit.code === null ? `was killed by ${exit.signal}` : `exited with code ${exit.code}`
      throw new BackendError('error', withStderr(`${this.#rule}: the sh block ${ending}`, exit.stderr))
    }
    const stdout = exit.stdout.trim()
    return { output: request.schema ? this.#structured(stdout, request.schema, exit.stderr) : stdout, usage: NO_USAGE }
  }

  #structured(stdout: string, schema: object, stderr: string) {
    let value: unknown
    try {
      value = JSON.parse(stdout)
    } catch {
      throw new BackendError(
        'schema-mismatch',
        withStderr(`${this.#rule}: the sh block exited with code 0 and its output is not JSON`, stderr),
      )
    }
    const problem = schemaProblem(schema, value)
    if (problem !== undefined)
      throw new BackendError(
        'schema-mismatch',
        withStderr(
          `${this.#rule}: the sh block exited with code 0 and its output does not match the schema: ${problem}`,
          stderr,
        ),
      )
    return value
  }
}
