export const meta = {
  name: 'smoke-stop',
  description: 'Smoke test of perigee stop against the real claude -p with Haiku',
}

try {
  await agent('Write a 3000-word story about a lighthouse. No titles and no comments.', {
    model: 'haiku',
    label: 'slow',
  })
} finally {
  log('released')
}
