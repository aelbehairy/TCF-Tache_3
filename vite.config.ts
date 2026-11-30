import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Relative asset paths + hash routing let the site work on GitHub Pages
// under https://<user>.github.io/<repository-name>/ without extra config.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 800 },
  plugins: [react()],
})
