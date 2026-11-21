export const meta = {
  name: 'smoke-exec',
  description: 'agent() que una regla exec del fichero de rutas ejecuta sin modelo',
  phases: [{ title: 'Exec' }],
}

phase('Exec')
return await agent('Ejecuta este bloque con Bash y devuelve su salida.\n\n```sh\nprintf \'{"word":"%s"}\' "$(echo pong)"\n```\n', {
  label: 'test:exec',
  schema: {
    type: 'object',
    properties: { word: { type: 'string', const: 'pong' } },
    required: ['word'],
    additionalProperties: false,
  },
})
