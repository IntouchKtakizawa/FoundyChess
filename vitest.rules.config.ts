import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@': resolve(import.meta.dirname, 'src') } },
  test: { environment: 'node', include: ['tests/rules/**/*.test.ts'], testTimeout: 20_000, hookTimeout: 30_000 },
})
