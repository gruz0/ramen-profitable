import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Three pages, each its own HTML entry, so /changelog/ and /iddqd/ keep real paths on GitHub Pages.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/ramen-profitable/' : '/',
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        changelog: 'changelog/index.html',
        iddqd: 'iddqd/index.html',
      },
    },
  },
}))
