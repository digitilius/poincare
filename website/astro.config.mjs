import { defineConfig } from 'astro/config'
import sitemap from '@astrojs/sitemap'

/** @type {import('astro').AstroUserConfig} */
export default defineConfig({
  site: 'https://poincare.digitilius.online',
  output: 'static',
  integrations: [sitemap()],
  build: {
    inlineStylesheets: 'auto',
  },
})