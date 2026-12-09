import { defineConfig } from 'vitest/config'

// Offline experiment runner (npm run evaluate). Not part of `validate`.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['scripts/**/*.eval.ts'],
    testTimeout: 600_000,
  },
})
