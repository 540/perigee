export const meta = {
  name: 'smoke-agent-type',
  description: 'agent() con agentType de un agente que lista sus tools y con schema',
  phases: [{ title: 'AgentType' }],
}

phase('AgentType')
return await agent('Devuelve word con el valor pong.', {
  label: 'lector',
  agentType: 'smoke-reader',
  model: 'haiku',
  schema: {
    type: 'object',
    properties: { word: { const: 'pong' } },
    required: ['word'],
    additionalProperties: false,
  },
})
