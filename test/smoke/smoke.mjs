export const meta = {
  name: 'smoke',
  description: 'Humo de perigeo contra claude -p real con Haiku',
}

phase('Smoke')
log('lanzando un agente con Haiku')
const reply = await agent('Responde solo con la palabra pong, en minúsculas, sin puntuación ni nada más.', {
  model: 'haiku',
  label: 'pong',
})
if (reply !== 'pong') throw new Error(`smoke esperaba pong y recibió: ${reply}`)
return reply
