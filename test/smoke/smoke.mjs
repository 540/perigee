export const meta = {
  name: 'smoke',
  description: 'Smoke test of perigee against the real claude -p with Haiku',
}

phase('Smoke')
log('starting an agent with Haiku')
const reply = (
  await agent('Answer only with the word pong, in lowercase, with no punctuation and nothing else.', {
    model: 'haiku',
    label: 'pong',
  })
)
  .trim()
  .toLowerCase()
if (reply !== 'pong') throw new Error(`smoke expected pong and got: ${reply}`)

const structured = await agent('Return word with the value pong.', {
  model: 'haiku',
  schema: {
    type: 'object',
    properties: { word: { type: 'string', enum: ['pong'] } },
    required: ['word'],
    additionalProperties: false,
  },
})
if (JSON.stringify(structured) !== '{"word":"pong"}') {
  throw new Error(`smoke expected {"word":"pong"} and got: ${JSON.stringify(structured)}`)
}

const impossible = await agent('Return n=4.', {
  model: 'haiku',
  label: 'impossible',
  schema: {
    type: 'object',
    properties: { n: { type: 'integer', minimum: 5, maximum: 3 } },
    required: ['n'],
    additionalProperties: false,
  },
})
if (impossible !== null) throw new Error(`smoke expected null from the impossible schema and got: ${JSON.stringify(impossible)}`)

const literal = (value) => ({
  type: 'object',
  properties: { word: { type: 'string', const: value } },
  required: ['word'],
  additionalProperties: false,
})
const say = async (value) => (await agent(`Return word with the value ${value}.`, { model: 'haiku', schema: literal(value) })).word

const words = await parallel(['one', 'two', 'three'].map((word) => () => say(word)))
if (words.join(',') !== 'one,two,three') throw new Error(`smoke expected one,two,three from parallel and got: ${words}`)

const piped = await pipeline(
  ['red', 'blue'],
  (color) => say(color),
  (prev, color) => say(`${prev}-${color}`),
)
if (piped.join(',') !== 'red-red,blue-blue') throw new Error(`smoke expected red-red,blue-blue from pipeline and got: ${piped}`)

const byDefault = (await agent('Answer only with the word pong, in lowercase, with no punctuation and nothing else.', { label: 'default-model' }))
  .trim()
  .toLowerCase()
if (byDefault !== 'pong') throw new Error(`smoke expected pong from the default model and got: ${byDefault}`)

if (budget.total !== 20000) throw new Error(`smoke expected budget.total 20000 and got: ${budget.total}`)
const spent = budget.spent()
if (!(spent > 0 && spent < 20000)) throw new Error(`smoke expected budget.spent() between 0 and 20000 and got: ${spent}`)

return [reply, ...words, ...piped, JSON.stringify(structured), `spent=${spent}`].join(' ')
