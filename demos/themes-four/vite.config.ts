import { defineConfig } from 'vite'
import { resolve } from 'node:path'

export default defineConfig({
  server: { port: 4177, strictPort: true },
  preview: { port: 4177, strictPort: true },
  resolve: {
    alias: {
      '@digitilius/poincare/style.css': resolve(import.meta.dirname, '../../dist/style.css'),
      '@digitilius/poincare': resolve(import.meta.dirname, '../../dist/poincare.mjs'),
    },
  },
})