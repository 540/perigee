export const meta = {
  name: 'smoke-stop',
  description: 'Humo de perigee stop contra claude -p real con Haiku',
}

try {
  await agent('Escribe un relato de 3000 palabras sobre un faro. Sin títulos ni comentarios.', {
    model: 'haiku',
    label: 'lento',
  })
} finally {
  log('liberado')
}
