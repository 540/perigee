import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, test } from 'node:test'
import { makeTempDir } from '../testing/fake-claude.ts'
import { RunDirectory } from './run-directory.ts'

describe('RunDirectory.unclassifiedPath', () => {
  test('gives a path that can be written for a label longer than a file name allows', () => {
    const runDirectory = new RunDirectory(join(makeTempDir(), 'run'))

    const path = runDirectory.unclassifiedPath('x'.repeat(300))

    assert.doesNotThrow(() => {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, 'salida')
    })
  })
})
