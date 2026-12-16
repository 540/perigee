import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { SKILL_NOTE as CODEX_SKILL_NOTE, FORMAT_PROMPT } from './codex-cli/codex-cli-backend.ts'
import {
  CONTINUE_PROMPT,
  SKILL_NOTE as OPENCODE_SKILL_NOTE,
  STAY_IN_REPO,
} from './opencode-cli/opencode-cli-backend.ts'

describe('backend prompt texts', () => {
  test('the codex SKILL_NOTE sends a Skill call to the Codex skill of the same name', () => {
    assert.match(CODEX_SKILL_NOTE, /^You run under Codex, which has no tool named Skill\./)
    assert.match(CODEX_SKILL_NOTE, /use the Codex skill with that name instead/)
    assert.match(CODEX_SKILL_NOTE, /never stop because the Skill tool is missing/)
  })

  test('the codex FORMAT_PROMPT asks for one JSON object and no more commands', () => {
    assert.equal(
      FORMAT_PROMPT,
      'Return the result of the work above as one JSON object that matches the output schema. Do not run any more commands.',
    )
  })

  test('the opencode SKILL_NOTE sends a Skill call to the skill tool with the name after the colon', () => {
    assert.match(OPENCODE_SKILL_NOTE, /^You run under opencode, whose skill tool is named skill\./)
    assert.match(OPENCODE_SKILL_NOTE, /call the skill tool with the part of the name after the colon instead/)
  })

  test('the opencode CONTINUE_PROMPT asks to continue where the agent stopped without redoing work', () => {
    assert.match(CONTINUE_PROMPT, /transient error/)
    assert.match(
      CONTINUE_PROMPT,
      /Continue the task exactly where you stopped; do not redo work that is already done\./,
    )
  })

  test('STAY_IN_REPO asks before using an external directory', () => {
    assert.deepEqual(STAY_IN_REPO, { action: 'external_directory', resource: '*', effect: 'ask' })
  })
})
