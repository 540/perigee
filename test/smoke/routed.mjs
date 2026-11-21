export const meta = {
  name: 'smoke-routed',
  description: 'agent() que el fichero de rutas manda a codex-cli con gpt-6-luna',
  phases: [{ title: 'Routed' }],
}

phase('Routed')
return await agent('Devuelve word con el valor pong.', {
  label: 'enrutado',
  model: 'haiku',
  schema: {
    type: 'object',
    properties: { word: { type: 'string', const: 'pong' } },
    required: ['word'],
    additionalProperties: false,
  },
})
