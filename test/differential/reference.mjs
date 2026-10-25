export const meta = {
  name: 'differential',
  description: 'Workflow de referencia de la prueba diferencial entre perigeo y la herramienta Workflow de Claude Code',
  phases: [{ title: 'Seed' }, { title: 'Fan' }, { title: 'Pipe' }, { title: 'Summary' }],
}

const constant = (field, value) => ({
  type: 'object',
  properties: { [field]: { const: value } },
  required: [field],
  additionalProperties: false,
})

const ask = (label, field, value) =>
  agent(`Devuelve ${field} con el valor ${JSON.stringify(value)}.`, {
    label,
    model: 'haiku',
    schema: constant(field, value),
  })

phase('Seed')
const seed = await ask('seed', 'n', 3)

phase('Fan')
const fan = await parallel([
  () => ask('fan-a', 'v', 'a'),
  () => {
    throw new Error('b')
  },
  () => ask('fan-c', 'v', 'c'),
])

phase('Pipe')
const pipe = await pipeline(
  args.items,
  (_, item) => ask(`pipe-${item}-1`, 's', `${item}-1`),
  (_, item) => ask(`pipe-${item}-2`, 's', `${item}-2`),
)

phase('Summary')
const summary = await agent(`Resume en una frase estos resultados: ${JSON.stringify({ seed, fan, pipe })}`, {
  label: 'summary',
  model: 'haiku',
})

return { seed, fan, pipe, summary }
