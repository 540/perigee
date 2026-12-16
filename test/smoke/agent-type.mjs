export const meta = {
  name: 'smoke-agent-type',
  description: 'agent() with the agentType of an agent that lists its tools, and with a schema',
  phases: [{ title: 'AgentType' }],
}

phase('AgentType')
return await agent('Return word with the value pong.', {
  label: 'reader',
  agentType: 'smoke-reader',
  model: 'haiku',
  schema: {
    type: 'object',
    properties: { word: { const: 'pong' } },
    required: ['word'],
    additionalProperties: false,
  },
})
