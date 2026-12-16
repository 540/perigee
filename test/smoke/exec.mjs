export const meta = {
  name: 'smoke-exec',
  description: 'agent() that an exec rule of the routes file runs with no model',
  phases: [{ title: 'Exec' }],
}

phase('Exec')
return await agent('Run this block with Bash and return its output.\n\n```sh\nprintf \'{"word":"%s"}\' "$(echo pong)"\n```\n', {
  label: 'test:exec',
  schema: {
    type: 'object',
    properties: { word: { type: 'string', const: 'pong' } },
    required: ['word'],
    additionalProperties: false,
  },
})
