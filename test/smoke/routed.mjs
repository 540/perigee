export const meta = {
  name: 'smoke-routed',
  description: 'agent() that the routes file sends to codex-cli with gpt-6-luna',
  phases: [{ title: 'Routed' }],
}

phase('Routed')
return await agent('Return word with the value pong.', {
  label: 'routed',
  model: 'haiku',
  schema: {
    type: 'object',
    properties: { word: { type: 'string', const: 'pong' } },
    required: ['word'],
    additionalProperties: false,
  },
})
