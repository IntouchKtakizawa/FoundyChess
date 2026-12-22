import { copyFileSync, mkdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { ROUTE_PATHS } from './src/routes.ts'

/**
 * GitHub Pages serves static files only. Writing a copy of index.html for every
 * known route makes deep links return HTTP 200; 404.html covers everything else.
 * Cloudflare Pages serves the same output unchanged.
 */
function staticRoutes(): Plugin {
  let outDir = 'dist'
  return {
    name: 'foundychess-static-routes',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const index = resolve(outDir, 'index.html')
      for (const path of ROUTE_PATHS) {
        if (path === '/') continue
        const dir = resolve(outDir, path.slice(1))
        mkdirSync(dir, { recursive: true })
        copyFileSync(index, resolve(dir, 'index.html'))
      }
      copyFileSync(index, resolve(outDir, '404.html'))
    },
  }
}

const { version } = JSON.parse(readFileSync(resolve(import.meta.dirname, 'package.json'), 'utf8')) as { version: string }

export default defineConfig({
  define: { 'import.meta.env.APP_VERSION': JSON.stringify(version) },
  base: process.env.BASE_PATH ?? '/FoundyChess/',
  plugins: [react(), tailwindcss(), staticRoutes()],
  resolve: { alias: { '@': resolve(import.meta.dirname, 'src') } },
  server: { open: false },
  preview: { open: false },
  build: {
      target: 'es2022',
      chunkSizeWarningLimit: 600,
      // Writes the bundled packages' licences. Not under .vite: Pages does not upload hidden folders.
      license: { fileName: 'licenses/bundled.md' },
      // Piece files stay separate, so only the chosen set is downloaded.
      assetsInlineLimit: (file) => (file.includes('assets/pieces') ? false : undefined),
    },
})
