import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src'), 'server-only': path.resolve(__dirname, 'tests/server-only-stub.ts') } },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 60_000,
    hookTimeout: 120_000,
    pool: 'forks',
    env: { CAST_DB_MEMORY: '1', CAST_INLINE_WORKER: '0', OPENAI_API_KEY: '', ANTHROPIC_API_KEY: '', DATABASE_URL: '' },
  },
});
