export const meta = {
  name: 'smoke',
  description: 'Humo de perigeo contra claude -p real con Haiku',
}

const reply = await agent('Responde solo con la palabra pong, en minúsculas, sin puntuación ni nada más.', { model: 'haiku' })
if (reply !== 'pong') throw new Error(`smoke esperaba pong y recibió: ${reply}`)

const structured = await agent('Devuelve word con el valor pong.', {
  model: 'haiku',
  schema: {
    type: 'object',
    properties: { word: { type: 'string', enum: ['pong'] } },
    required: ['word'],
    additionalProperties: false,
  },
})
if (JSON.stringify(structured) !== '{"word":"pong"}') {
  throw new Error(`smoke esperaba {"word":"pong"} y recibió: ${JSON.stringify(structured)}`)
}

return { reply, structured }
