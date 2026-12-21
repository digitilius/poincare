import { defineConfig } from 'vite'
import { resolve } from 'node:path'

export default defineConfig({
  publicDir: resolve(import.meta.dirname, '../spring-spike4/public'),
  server: { port: 4176, strictPort: true },
  preview: { port: 4176, strictPort: true },
  resolve: {
    alias: {
      '@digitilius/poincare/style.css': resolve(import.meta.dirname, '../../dist/style.css'),
      '@digitilius/poincare': resolve(import.meta.dirname, '../../dist/poincare.mjs'),
    },
  },
})