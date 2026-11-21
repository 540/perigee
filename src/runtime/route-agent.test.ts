import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { FakeBackend } from '../backends/fake-backend.ts'
import { routeAgent } from './route-agent.ts'

const claude = new FakeBackend(() => 'claude', { name: 'claude-cli' })
const codex = new FakeBackend(() => 'codex', { name: 'codex-cli' })
const defaultRoute = { backend: claude, defaultModel: 'sonnet' }
const backends = {
  'claude-cli': defaultRoute,
  'codex-cli': { backend: codex, defaultModel: 'gpt-default' },
}

describe('choice of backend and model for an agent', () => {
  test('with no rule the agent goes to the default backend with the call model, else its default model', () => {
    assert.deepEqual(routeAgent(undefined, 'opus', defaultRoute, backends), { backend: claude, model: 'opus' })
    assert.deepEqual(routeAgent(undefined, undefined, defaultRoute, backends), { backend: claude, model: 'sonnet' })
  })

  test('a rule with no backend keeps the default backend and gives its model', () => {
    const rule = { match: {}, model: 'haiku' }
    assert.deepEqual(routeAgent(rule, 'opus', defaultRoute, backends), { backend: claude, model: 'haiku' })
  })

  test('a rule with a backend sends the agent there, with the call model, else the default model of that backend', () => {
    const rule = { match: {}, backend: 'codex-cli' }
    assert.deepEqual(routeAgent(rule, 'opus', defaultRoute, backends), { backend: codex, model: 'opus' })
    assert.deepEqual(routeAgent(rule, undefined, defaultRoute, backends), { backend: codex, model: 'gpt-default' })
  })

  test('an empty model counts as none', () => {
    const rule = { match: {}, backend: 'codex-cli', model: '' }
    assert.deepEqual(routeAgent(rule, '', defaultRoute, backends), { backend: codex, model: 'gpt-default' })
  })

  test('a rule that names a backend that is not configured is an error', () => {
    const rule = { match: {}, backend: 'opencode-cli' }
    assert.throws(() => routeAgent(rule, 'opus', defaultRoute, backends), {
      message: 'routes: backend opencode-cli is not configured',
    })
  })
})
