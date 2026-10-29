import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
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
})
