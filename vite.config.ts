import { normalizePath, type Plugin } from 'vite'
import { configDefaults, defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { approvedOwner } from './website/publisher.ts'
import { services, headers } from './website/hosting.ts'
import react from '@vitejs/plugin-react'

// The research executables and Vitest always use their original Node validation boundary.
function web(): Plugin {
  return {
    name: 'fox-hen-browser',
    enforce: 'pre',
    generateBundle(_, bundle) {
      if (process.env.VITEST) return
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue
        const ids = Object.entries(chunk.modules)
          .filter(([, m]) => m.renderedLength > 0)
          .map(([id]) => normalizePath(id).replace(normalizePath(process.cwd()) + '/', ''))
          .sort()
        mkdirSync('website/results/platform', { recursive: true })
        writeFileSync(
          'website/results/platform/' +
            (chunk.facadeModuleId?.endsWith('/worker.ts')
              ? 'worker'
              : chunk.isEntry
                ? 'main'
                : chunk.name) +
            '-modules.json',
          JSON.stringify(ids, null, 2) + '\n',
        )
      }
    },
    resolveId(id, importer) {
      if (process.env.VITEST) return
      if (id === '#regional-guard')
        return normalizePath(fileURLToPath(new URL('./website/evidence.ts', import.meta.url)))
      if (
        id === './io.ts' &&
        importer?.replaceAll('\\', '/').match(/\/reinforcement\/(model|encoding)\.ts$/)
      )
        return normalizePath(fileURLToPath(new URL('./website/bridge.ts', import.meta.url)))
    },
  }
}
export default defineConfig({
  test: {
    exclude: [
      ...configDefaults.exclude,
      'portfolio/**',
      '.check/**',
      'h8/.cache/**',
      'h8/.cpu/**',
      'h8/.venv/**',
    ],
  },
  base: './',
  define: {
    __SERVICES__: JSON.stringify(services()),
    __FOX_OWNER__: JSON.stringify(
      approvedOwner(
        existsSync('website/publisher.local')
          ? JSON.parse(readFileSync('website/publisher.local', 'utf8'))
          : {},
      ),
    ),
  },
  plugins: [
    web(),
    react(),
    {
      name: 'static-icon',
      apply: 'build',
      generateBundle() {
        for (const [fileName, path] of Object.entries({
          'fox.svg': 'public/fox.svg',
          'licences.txt': 'THIRD_PARTY_NOTICES.md',
          _headers: 'website/_headers',
          '404.html': 'website/404.html',
        }))
          this.emitFile({
            type: 'asset',
            fileName,
            source: fileName === '_headers' ? headers() : readFileSync(path),
          })
      },
    },
  ],
  worker: { format: 'es', plugins: () => [web()] },
  build: {
    copyPublicDir: false,
    target: 'es2022',
    assetsInlineLimit: (file) => (/frontier\d{3}\.bin$/.test(file) ? false : undefined),
  },
})
