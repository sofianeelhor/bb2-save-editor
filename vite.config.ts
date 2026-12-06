import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  base: './',
  plugins: [svelte()],
  build: { chunkSizeWarningLimit: 1024 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 120000 },
});
