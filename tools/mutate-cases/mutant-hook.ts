import type { InitializeHook, ResolveHook } from 'node:module'

type Redirect = { original: string; copy: string }

let redirect: Redirect

export const initialize: InitializeHook<Redirect> = (data) => {
  redirect = data
}

export const resolve: ResolveHook = async (specifier, context, nextResolve) => {
  const resolved = await nextResolve(specifier, context)
  return resolved.url === redirect.original ? { ...resolved, url: redirect.copy } : resolved
}
