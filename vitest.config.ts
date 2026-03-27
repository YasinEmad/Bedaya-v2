import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@components': path.resolve(__dirname, './src/components'),
      '@ui': path.resolve(__dirname, './src/components/ui'),
      '@lib': path.resolve(__dirname, './src/lib'),
      '@shared': path.resolve(__dirname, './shared'),
    },
  },
  test: {
    globals: true,
    include: ['tests/vitest/**/*.vitest.test.ts', 'tests/vitest/**/*.vitest.test.tsx'],
    environment: 'node',
    pool: 'forks',
    environmentMatchGlobs: [
      ['tests/vitest/client/**', 'jsdom'],
    ],
  },
});
