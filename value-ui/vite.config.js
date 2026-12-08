import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

export default defineConfig({
  plugins: [svelte()],
  build: {
    // The report is one document: a single script chunk keeps the built app
    // loadable from a plain static host without a module waterfall.
    target: 'es2022',
    sourcemap: true,
  },
})
