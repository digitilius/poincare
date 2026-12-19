import { describe, expect, it } from 'vitest'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

async function allTsFiles(dir: string): Promise<string[]> {
  const out: string[] = []
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name)
    if (ent.isDirectory()) out.push(...(await allTsFiles(p)))
    else if (ent.name.endsWith('.ts')) out.push(p)
  }
  return out
}

describe('static boundaries', () => {
  it('src has no Spring/Java FQCN strings', async () => {
    const files = await allTsFiles(join(process.cwd(), 'src'))
    const forbidden = /org\.springframework|javax\.|java\.lang\./
    for (const f of files) {
      const text = await readFile(f, 'utf8')
      expect(forbidden.test(text), `forbidden string in ${f}`).toBe(false)
    }
  })

  it('demos do not import d3-hypertree', async () => {
    const dirs = ['demos', 'consumer-smoke']
    for (const d of dirs) {
      let files: string[] = []
      try {
        files = await allTsFiles(join(process.cwd(), d))
      } catch {
        continue
      }
      for (const f of files) {
        const text = await readFile(f, 'utf8')
        expect(text.includes('d3-hypertree')).toBe(false)
        expect(/Hypertree|mergeId|unitdisk|gotoNode/.test(text)).toBe(false)
      }
    }
  })
})