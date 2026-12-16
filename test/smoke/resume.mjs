export const meta = {
  name: 'smoke-resume',
  description: 'Smoke test of perigee resume against the real claude -p with Haiku',
}

const words = await parallel(
  ['north', 'south'].map(
    (word) => () =>
      agent(`Return word with the value ${word}.`, {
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
if (joined !== 'north south') throw new Error(`smoke-resume expected north south and got: ${joined}`)
return joined
