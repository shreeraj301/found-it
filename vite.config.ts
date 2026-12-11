import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

// A plain Vite build for Cloudflare Pages (found-it.shreerajnarwade.com). The Figma Make plugins are gone: none of
// them ran in a production build except the one that wrote the page shell, which now lives in index.html itself.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
