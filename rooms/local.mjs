import { build } from 'esbuild'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { readFileSync } from 'node:fs'
export async function server({ port = 0, persist = false, expiry = false } = {}) {
  const config = JSON.parse(readFileSync('rooms/wrangler.jsonc'))
  const { outputFiles } = await build({
    entryPoints: ['rooms/' + config.main],
    bundle: true,
    format: 'esm',
    target: 'es2022',
    write: false,
    plugins: expiry
      ? [
          {
            name: 'short-lifetime',
            setup(b) {
              b.onLoad({ filter: /game\.ts$/ }, ({ path }) => ({
                loader: 'ts',
                contents: readFileSync(path, 'utf8').replace(/86_?400_?000|86400000/, '1400'),
              }))
            },
          },
        ]
      : [],
  })
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: outputFiles[0].text,
      compatibilityDate: config.compatibility_date,
      host: '127.0.0.1',
      port,
      bindings: { LOCAL: 'yes' },
      durableObjects: { ROOM: { className: 'MatchRoom', useSQLite: true } },
      resourcePersistencePath: persist || undefined,
      ratelimits: Object.fromEntries(config.ratelimits.map(({ name, ...limit }) => [name, limit])),
    }),
  )
  try {
    const endpoint = (await mf.ready).origin
    return { endpoint, dispose: () => mf.dispose() }
  } catch (e) {
    await mf.dispose()
    throw e
  }
}
