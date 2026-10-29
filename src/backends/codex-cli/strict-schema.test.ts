import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Ajv } from 'ajv'
import { strictSchema, withoutAddedNulls } from './strict-schema.ts'

const SCHEMA = {
  type: 'object',
  properties: {
    word: { type: 'string' },
    note: { type: 'string' },
    items: {
      type: 'array',
      items: { type: 'object', properties: { id: { type: 'integer' }, tag: { type: 'string' } }, required: ['id'] },
    },
  },
  required: ['word', 'items'],
}

const FINDING_SCHEMA = {
  type: 'object',
  properties: {
    severity: { type: 'string', enum: ['critical', 'cleanup'] },
    visible: { type: 'boolean' },
    rule: { type: 'string' },
  },
  required: ['severity', 'visible'],
  anyOf: [{ properties: { visible: { const: false } } }, { properties: { severity: { const: 'critical' } } }],
}

const BRANCHED_SCHEMA = {
  type: 'object',
  anyOf: [
    { type: 'object', properties: { kind: { const: 'a' }, note: { type: 'string' } }, required: ['kind'] },
    { type: 'object', properties: { kind: { const: 'b' } }, required: ['kind'] },
  ],
}

const ajv = new Ajv({ strict: false })

describe('strictSchema', () => {
  test('requires every property, makes the optional ones nullable and closes every object', () => {
    assert.deepEqual(strictSchema(SCHEMA), {
      type: 'object',
      properties: {
        word: { type: 'string' },
        note: { anyOf: [{ type: 'string' }, { type: 'null' }] },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: { id: { type: 'integer' }, tag: { anyOf: [{ type: 'string' }, { type: 'null' }] } },
            required: ['id', 'tag'],
            additionalProperties: false,
          },
        },
      },
      required: ['word', 'note', 'items'],
      additionalProperties: false,
    })
  })

  test('drops the anyOf branches that only constrain the properties of the parent object', () => {
    const finding = { severity: 'critical', visible: true, rule: null }

    assert.equal((strictSchema(FINDING_SCHEMA) as { anyOf?: unknown }).anyOf, undefined)
    assert.ok(ajv.validate(strictSchema(FINDING_SCHEMA) as object, finding))
  })

  test('treats a property named properties as a property and not as a schema keyword', () => {
    const schema = { type: 'object', properties: { properties: { type: 'string' } } }

    assert.deepEqual(strictSchema(schema), {
      type: 'object',
      properties: { properties: { anyOf: [{ type: 'string' }, { type: 'null' }] } },
      required: ['properties'],
      additionalProperties: false,
    })
  })

  test('closes the objects inside anyOf branches', () => {
    assert.deepEqual((strictSchema(BRANCHED_SCHEMA) as { anyOf: unknown[] }).anyOf[1], {
      type: 'object',
      properties: { kind: { const: 'b' } },
      required: ['kind'],
      additionalProperties: false,
    })
  })
})

describe('withoutAddedNulls', () => {
  test('removes the nulls of optional properties and keeps the rest', () => {
    const output = {
      word: 'pong',
      note: null,
      items: [
        { id: 1, tag: null },
        { id: 2, tag: 'b' },
      ],
    }

    assert.deepEqual(withoutAddedNulls(SCHEMA, output), { word: 'pong', items: [{ id: 1 }, { id: 2, tag: 'b' }] })
  })

  test('removes the nulls of optional properties inside anyOf branches', () => {
    const output = withoutAddedNulls(BRANCHED_SCHEMA, { kind: 'a', note: null })

    assert.deepEqual(output, { kind: 'a' })
    assert.ok(ajv.validate(BRANCHED_SCHEMA, output))
  })

  test('keeps a null that the parent requires when an anyOf branch also names the property', () => {
    const output = { severity: 'critical', visible: null, rule: null }

    assert.deepEqual(withoutAddedNulls(FINDING_SCHEMA, output), { severity: 'critical', visible: null })
  })
})
