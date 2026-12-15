import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

// A plain Vite build for Cloudflare Pages (found-it.shreerajnarwade.com). The Figma Make plugins are gone: none of
// them ran in a production build except the one that wrote the page shell, which now lives in index.html itself.
export default defineConfig({
  plugins: [{
    name: 'local-brand-assets',
    apply: 'build',
    enforce: 'pre',
    load(id) {
      if (!id.endsWith('/src/catalog.json') || process.env.STANDALONE) return
      const catalog = JSON.parse(readFileSync(id,'utf8'))
      for (const brand of Object.values(catalog) as {src:string}[]) {
        const source = Buffer.from(brand.src.split(',')[1], 'base64')
        const fileName = 'assets/brands/'+createHash('sha256').update(source).digest('hex').slice(0,20)+'.svg'
        this.emitFile({type:'asset',fileName,source})
        brand.src = '/'+fileName
      }
      return JSON.stringify(catalog)
    }
  },react(), tailwindcss()],
  build: process.env.STANDALONE ? {rolldownOptions:{output:{codeSplitting:false}}} : {},
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
