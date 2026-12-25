import { defineConfig } from 'astro/config'
import mdx from '@astrojs/mdx'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import sitemap from '@astrojs/sitemap'

/** @type {import('astro').AstroUserConfig} */
export default defineConfig({
  site: 'https://poincare.digitilius.online',
  output: 'static',
  trailingSlash: 'always',
  integrations: [
    mdx({
      remarkPlugins: [remarkMath],
      rehypePlugins: [rehypeKatex],
    }),
    sitemap(),
  ],
  build: {
    format: 'directory',
    inlineStylesheets: 'auto',
  },
})