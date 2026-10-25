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

const words = await parallel(
  ['uno', 'dos', 'tres'].map(
    (word) => () => agent(`Responde solo con la palabra ${word}, en minúsculas, sin puntuación ni nada más.`, { model: 'haiku' }),
  ),
)
if (words.join(',') !== 'uno,dos,tres') throw new Error(`smoke esperaba uno,dos,tres de parallel y recibió: ${words}`)

const piped = await pipeline(
  ['rojo', 'azul'],
  (color) => agent(`Responde solo con la palabra ${color}, en minúsculas, sin puntuación ni nada más.`, { model: 'haiku' }),
  (prev, color) =>
    agent(`Repite exactamente esta cadena, sin comillas ni nada más: "${prev}-${color}"`, { model: 'haiku' }),
)
if (piped.join(',') !== 'rojo-rojo,azul-azul') throw new Error(`smoke esperaba rojo-rojo,azul-azul de pipeline y recibió: ${piped}`)

return [reply, ...words, ...piped].join(' ')
