import tailwindcss from '@tailwindcss/vite';
import { configDefaults, defineConfig } from 'vitest/config';

const input = ['index.html', 'classic.html', 'party.html'];

export default defineConfig(({ mode }) => ({
  plugins: [tailwindcss()],
  // itch.io serves a game from a subfolder, and gets Party only.
  base: mode === 'itch' ? './' : '/',
  build: mode === 'itch' ? { outDir: 'dist-itch', rolldownOptions: { input: 'index.html' } } : { rolldownOptions: { input } },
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
    // Copies of the repo that agents work in.
    exclude: [...configDefaults.exclude, '.claude/**'],
  },
}));
