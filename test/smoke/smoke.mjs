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

const impossible = await agent('Devuelve n=4.', {
  model: 'haiku',
  label: 'imposible',
  schema: {
    type: 'object',
    properties: { n: { type: 'integer', minimum: 5, maximum: 3 } },
    required: ['n'],
    additionalProperties: false,
  },
})
if (impossible !== null) throw new Error(`smoke esperaba null del esquema imposible y recibió: ${JSON.stringify(impossible)}`)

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

if (budget.total !== 20000) throw new Error(`smoke esperaba budget.total 20000 y recibió: ${budget.total}`)
const spent = budget.spent()
if (!(spent > 0 && spent < 20000)) throw new Error(`smoke esperaba budget.spent() entre 0 y 20000 y recibió: ${spent}`)

return [reply, ...words, ...piped, JSON.stringify(structured), `spent=${spent}`].join(' ')
