export const meta = {
  name: 'smoke-resume',
  description: 'Humo del resume de perigeo contra claude -p real con Haiku',
}

const words = await parallel(
  ['norte', 'sur'].map(
    (word) => () => agent(`Responde solo con la palabra ${word}, en minúsculas, sin puntuación ni nada más.`, { model: 'haiku' }),
  ),
)
return words.join(' ')
