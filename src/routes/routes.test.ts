import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { makeTempDir } from '../testing/fake-claude.ts'
import { loadRoutes, type RouteRule, type Routes, workflowRouter } from './routes.ts'

const BACKENDS = ['claude-cli', 'codex-cli']

const writeRoutes = (path: string, content: unknown) => {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, typeof content === 'string' ? content : JSON.stringify(content))
  return path
}

const places = () => {
  const cwd = makeTempDir()
  const home = makeTempDir()
  return { cwd, home, repoFile: join(cwd, '.perigeo', 'routes.json'), homeFile: join(home, 'routes.json') }
}

const SECTION = { '*': [{ match: {}, model: 'm' }] }

const routes = (sections: Record<string, RouteRule[]>): Routes => ({ path: '/routes.json', sections })

const invalid = (content: unknown) => {
  const { cwd, home, repoFile } = places()
  writeRoutes(repoFile, content)
  return () => loadRoutes({ cwd, home }, BACKENDS)
}

describe('location of the routes file', () => {
  test('no routes file gives no routes', () => {
    const { cwd, home } = places()

    assert.equal(loadRoutes({ cwd, home }, BACKENDS), undefined)
  })

  test('the --routes file wins over the file of the repository and of the home', () => {
    const { cwd, home, repoFile, homeFile } = places()
    writeRoutes(repoFile, SECTION)
    writeRoutes(homeFile, SECTION)
    const flag = writeRoutes(join(makeTempDir(), 'mine.json'), { implement: [{ match: {}, model: 'flag' }] })

    const loaded = loadRoutes({ flag, cwd, home }, BACKENDS)

    assert.equal(loaded?.path, flag)
    assert.deepEqual(loaded?.sections, { implement: [{ match: {}, model: 'flag' }] })
  })

  test('the file of the repository wins over the file of the home, with no merge', () => {
    const { cwd, home, repoFile, homeFile } = places()
    writeRoutes(repoFile, { implement: [{ match: {}, model: 'repo' }] })
    writeRoutes(homeFile, SECTION)

    const loaded = loadRoutes({ cwd, home }, BACKENDS)

    assert.equal(loaded?.path, repoFile)
    assert.deepEqual(loaded?.sections, { implement: [{ match: {}, model: 'repo' }] })
  })

  test('the file of the home applies when the repository has none', () => {
    const { cwd, home, homeFile } = places()
    writeRoutes(homeFile, SECTION)

    assert.equal(loadRoutes({ cwd, home }, BACKENDS)?.path, homeFile)
  })

  test('a --routes flag that names a missing file is an error, even with other files present', () => {
    const { cwd, home, repoFile } = places()
    writeRoutes(repoFile, SECTION)
    const missing = join(makeTempDir(), 'missing.json')

    assert.throws(() => loadRoutes({ flag: missing, cwd, home }, BACKENDS), {
      message: `routes file not found: ${missing}`,
    })
  })
})

describe('validation of the routes file', () => {
  test('invalid JSON names the file', () => {
    const { cwd, home, repoFile } = places()
    writeRoutes(repoFile, '{ "*": [')

    assert.throws(
      () => loadRoutes({ cwd, home }, BACKENDS),
      (error: Error) => error.message.startsWith(`invalid routes ${repoFile}: `),
    )
  })

  test('a rule with exec true and no backend nor model is valid', () => {
    const { cwd, home, repoFile } = places()
    writeRoutes(repoFile, { implement: [{ match: { label: 'test:*' }, exec: true }] })

    assert.deepEqual(loadRoutes({ cwd, home }, BACKENDS)?.sections, {
      implement: [{ match: { label: 'test:*' }, exec: true }],
    })
  })

  test('exec accepts only true', () => {
    assert.throws(invalid({ implement: [{ match: {}, exec: false }] }), {
      message: /: \/implement\/0\/exec must be true$/,
    })
  })

  test('a rule with exec must not give backend or model', () => {
    assert.throws(invalid({ implement: [{ match: {}, exec: true, backend: 'codex-cli' }] }), {
      message: /: \/implement\/0 must not give backend or model with exec$/,
    })
    assert.throws(invalid({ implement: [{ match: {}, exec: true, model: 'haiku' }] }), {
      message: /: \/implement\/0 must not give backend or model with exec$/,
    })
  })

  test('an unknown selector is an unknown key of the match', () => {
    assert.throws(invalid({ '*': [{ match: { prompt: 'x' }, model: 'm' }] }), {
      message: /: unknown key \/\*\/0\/match\/prompt$/,
    })
  })

  test('an unknown backend name names the configured backends', () => {
    assert.throws(invalid({ '*': [{ match: {}, backend: 'gemini-cli' }] }), {
      message: /: \/\*\/0\/backend must be one of claude-cli, codex-cli$/,
    })
  })

  test('a rule with no backend, no model and no exec is an error', () => {
    assert.throws(invalid({ '*': [{ match: { label: 'x' } }] }), {
      message: /: \/\*\/0 must give backend, model or exec$/,
    })
  })

  test('an empty rule is an error', () => {
    assert.throws(invalid({ '*': [{}] }), {
      message: /: \/\*\/0 must give backend, model or exec; \/\*\/0 must have required property 'match'$/,
    })
  })

  test('a section that is not a list is an error', () => {
    assert.throws(invalid({ implement: { match: {}, model: 'm' } }), { message: /: \/implement must be array$/ })
  })

  test('a file that is not an object is an error', () => {
    assert.throws(invalid([]), { message: /: \/ must be object$/ })
  })

  test('an empty selector or model is an error', () => {
    assert.throws(invalid({ '*': [{ match: { label: '' }, model: '' }] }), {
      message:
        /: \/\*\/0\/match\/label must NOT have fewer than 1 characters; \/\*\/0\/model must NOT have fewer than 1 characters$/,
    })
  })
})

describe('matching of the rules', () => {
  test('match {} matches every agent', () => {
    const router = workflowRouter(routes({ '*': [{ match: {}, model: 'all' }] }), 'implement')

    assert.equal(router.route({})?.model, 'all')
  })

  test('every given selector must match', () => {
    const router = workflowRouter(
      routes({ '*': [{ match: { label: 'review', phase: 'Review', model: 'haiku', agentType: 'r' }, model: 'x' }] }),
      'implement',
    )
    const agent = { label: 'review', phase: 'Review', model: 'haiku', agentType: 'r' }

    assert.equal(router.route(agent)?.model, 'x')
    assert.equal(router.route({ ...agent, label: 'other' }), undefined)
    assert.equal(router.route({ ...agent, phase: 'Other' }), undefined)
    assert.equal(router.route({ ...agent, model: 'opus' }), undefined)
    assert.equal(router.route({ ...agent, agentType: 'other' }), undefined)
  })

  test('an agent with no value for a selector does not match it, not even with *', () => {
    const router = workflowRouter(routes({ '*': [{ match: { label: '*' }, model: 'x' }] }), 'implement')

    assert.equal(router.route({}), undefined)
    assert.equal(router.route({ label: '' }), undefined)
    assert.equal(router.route({ label: 'any' })?.model, 'x')
  })

  test('* in a value is a glob for any run of characters', () => {
    const router = workflowRouter(routes({ '*': [{ match: { label: 'review:*:end' }, model: 'x' }] }), 'implement')

    assert.equal(router.route({ label: 'review::end' })?.model, 'x')
    assert.equal(router.route({ label: 'review:a:b:end' })?.model, 'x')
    assert.equal(router.route({ label: 'xreview:a:end' }), undefined)
    assert.equal(router.route({ label: 'review:a:endx' }), undefined)
  })

  test('a value has no other pattern syntax', () => {
    const router = workflowRouter(routes({ '*': [{ match: { label: 'a.[bc]?+' }, model: 'x' }] }), 'implement')

    assert.equal(router.route({ label: 'a.[bc]?+' })?.model, 'x')
    assert.equal(router.route({ label: 'ax[bc]?+' }), undefined)
    assert.equal(router.route({ label: 'a.b' }), undefined)
  })

  test('the last rule that matches decides as a whole, with no merge of fields', () => {
    const router = workflowRouter(
      routes({
        '*': [
          { match: {}, backend: 'codex-cli', model: 'first' },
          { match: { label: 'r' }, model: 'second' },
        ],
      }),
      'implement',
    )

    assert.deepEqual(router.route({ label: 'r' }), { match: { label: 'r' }, model: 'second' })
    assert.deepEqual(router.route({ label: 'other' })?.model, 'first')
  })

  test('the rules of the workflow come after the rules of *, and other workflows do not apply', () => {
    const router = workflowRouter(
      routes({
        implement: [{ match: {}, model: 'workflow' }],
        '*': [{ match: {}, model: 'star' }],
        review: [{ match: {}, model: 'other' }],
      }),
      'implement',
    )

    assert.equal(router.route({})?.model, 'workflow')
    assert.equal(workflowRouter(routes({ '*': [{ match: {}, model: 'star' }] }), 'implement').route({})?.model, 'star')
  })

  test('no routes match no agent', () => {
    assert.equal(workflowRouter(undefined, 'implement').route({ label: 'x' }), undefined)
  })

  test('unmatched lists the rules of * and of the workflow that matched no agent, not those of other workflows nor a rule that matched and lost to a later rule', () => {
    const router = workflowRouter(
      routes({
        '*': [
          { match: { model: 'haiku' }, model: 'a' },
          { match: { label: 'seen' }, model: 'b' },
        ],
        implement: [
          { match: { phase: 'Review' }, model: 'c' },
          { match: { label: 'seen' }, model: 'd' },
        ],
        review: [{ match: { label: 'never' }, model: 'e' }],
      }),
      'implement',
    )

    router.route({ label: 'seen' })

    assert.deepEqual(router.unmatched(), [
      { section: '*', index: 0, match: { model: 'haiku' } },
      { section: 'implement', index: 0, match: { phase: 'Review' } },
    ])
  })
})
