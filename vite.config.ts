import { existsSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

const input = [
  'index.html',
  'heist.html',
  'classic.html',
  'party.html',
  ...(existsSync('gallery.html') ? ['gallery.html'] : []),
];

export default defineConfig({
  plugins: [tailwindcss()],
  build: {
    rollupOptions: { input },
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
        ws: true,
      },
    },
  },
  test: {
    environment: 'node',
    pool: 'threads',
  },
});
