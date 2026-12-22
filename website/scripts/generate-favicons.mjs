import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'
import { PNG } from 'pngjs'

const publicDir = resolve(import.meta.dirname, '../public')
const png32Path = resolve(publicDir, 'favicon-32.png')

const png32 = readFileSync(png32Path)

await sharp(png32)
  .resize(180, 180, { kernel: sharp.kernel.lanczos3 })
  .png()
  .toFile(resolve(publicDir, 'apple-touch-icon.png'))

const sizes = [16, 32, 48]
const pngBuffers = await Promise.all(
  sizes.map((s) => sharp(png32).resize(s, s).png().toBuffer()),
)

function pngToIco(buffers) {
  const count = buffers.length
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(count, 4)
  let offset = 6 + 16 * count
  const entries = []
  for (let i = 0; i < count; i++) {
    const img = PNG.sync.read(buffers[i])
    const entry = Buffer.alloc(16)
    entry[0] = img.width === 256 ? 0 : img.width
    entry[1] = img.height === 256 ? 0 : img.height
    entry[2] = 0
    entry[3] = 0
    entry.writeUInt16LE(1, 4)
    entry.writeUInt16LE(32, 6)
    entry.writeUInt32LE(buffers[i].length, 8)
    entry.writeUInt32LE(offset, 12)
    entries.push(entry)
    offset += buffers[i].length
  }
  return Buffer.concat([header, ...entries, ...buffers])
}

writeFileSync(resolve(publicDir, 'favicon.ico'), pngToIco(pngBuffers))

const faviconSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" role="img" aria-label="Digitilius Poincaré">
  <circle cx="16" cy="16" r="15" fill="#222629"/>
  <circle cx="16" cy="16" r="13.5" fill="none" stroke="#ffffff" stroke-width="0.6" opacity="0.35"/>
  <path fill="#ffffff" fill-rule="evenodd" d="M16 4c6.6 0 12 5.4 12 12s-5.4 12-12 12S4 22.6 4 16 9.4 4 16 4zm0 2.2a9.8 9.8 0 1 0 0 19.6 9.8 9.8 0 0 0 0-19.6zm-1.2 3.1 2.4 4.2 4.8.7-3.5 3.4.8 4.7-4.5-2.4-4.5 2.4.8-4.7-3.5-3.4 4.8-.7 2.4-4.2z"/>
</svg>
`
writeFileSync(resolve(publicDir, 'poincare-favicon.svg'), faviconSvg)
console.log('generate-favicons: wrote favicon.ico, apple-touch-icon.png, poincare-favicon.svg')