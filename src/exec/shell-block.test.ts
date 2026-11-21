import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { shellBlock } from './shell-block.ts'

describe('the sh block of a prompt', () => {
  test('is the body of the first fenced block whose info string is sh, with its lines intact', () => {
    const prompt = 'Run the tests:\n\n```sh\ncd app\nnpm test -- --reporter dot\n```\n\nThen report.'

    assert.equal(shellBlock(prompt), 'cd app\nnpm test -- --reporter dot')
  })

  test('accepts bash, a tilde fence, a longer fence and words after the info string', () => {
    assert.equal(shellBlock('~~~bash\necho a\n~~~'), 'echo a')
    assert.equal(shellBlock('````sh title\necho ```\n````'), 'echo ```')
    assert.equal(shellBlock('``` bash \r\necho a\r\n```'), 'echo a')
  })

  test('skips the blocks of other languages, also when they contain a sh fence', () => {
    const prompt = '```json\n{"a": 1}\n```\n````md\n```sh\necho inner\n```\n````\n```sh\necho outer\n```'

    assert.equal(shellBlock(prompt), 'echo outer')
  })

  test('removes the indentation of the opening fence from each line of the body', () => {
    assert.equal(
      shellBlock('  ```sh\n  cat <<EOF\n  value\n  EOF\n    deeper\n one\n  ```'),
      'cat <<EOF\nvalue\nEOF\n  deeper\none',
    )
  })

  test('takes the first sh block when there are several', () => {
    assert.equal(shellBlock('```sh\necho one\n```\n```bash\necho two\n```'), 'echo one')
  })

  test('runs to the end of the prompt when the sh block has no closing fence', () => {
    assert.equal(shellBlock('```sh\necho a\necho b'), 'echo a\necho b')
  })

  test('is undefined with no sh block, with a block of no language, or with a command only in prose', () => {
    assert.equal(shellBlock('Run `npm test` and report.'), undefined)
    assert.equal(shellBlock('```\nnpm test\n```'), undefined)
    assert.equal(shellBlock('```shell\nnpm test\n```'), undefined)
    assert.equal(shellBlock('```python\nprint(1)\n```'), undefined)
    assert.equal(shellBlock('``` sh`x\nnpm test\n```'), undefined)
  })
})
