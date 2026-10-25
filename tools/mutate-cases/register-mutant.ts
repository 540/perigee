import { register } from 'node:module'
import { pathToFileURL } from 'node:url'

register('./mutant-hook.ts', import.meta.url, {
  data: {
    original: pathToFileURL(process.env.PERIGEO_MUTANT_ORIGINAL as string).href,
    copy: pathToFileURL(process.env.PERIGEO_MUTANT_COPY as string).href,
  },
})
