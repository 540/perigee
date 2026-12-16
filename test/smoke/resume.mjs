export const meta = {
  name: 'smoke-resume',
  description: 'Humo del resume de perigee contra claude -p real con Haiku',
}

const words = await parallel(
  ['norte', 'sur'].map(
    (word) => () =>
      agent(`Devuelve word con el valor ${word}.`, {
        model: 'haiku',
        schema: {
          type: 'object',
          properties: { word: { type: 'string', const: word } },
          required: ['word'],
          additionalProperties: false,
        },
      }),
  ),
)
const joined = words.map(({ word }) => word).join(' ')
if (joined !== 'norte sur') throw new Error(`smoke-resume esperaba norte sur y recibió: ${joined}`)
return joined
