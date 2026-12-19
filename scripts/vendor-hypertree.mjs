#!/usr/bin/env node
/**
 * Vendor d3-hypertree @ b0fd564 into vendor/d3-hypertree-2.0.0-b0fd564.tgz
 * Reproducible: see vendor/README.md
 */
import { createHash } from 'node:crypto'
import { execSync } from 'node:child_process'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PIN = 'b0fd56441df9d8aa2b4dab170c35d52bc7b32daf'
const REPO = 'https://github.com/glouwa/d3-hypertree.git'
const TGZ_NAME = 'd3-hypertree-2.0.0-b0fd564.tgz'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const vendorDir = join(root, 'vendor')
const workDir = join(vendorDir, '.build-hypertree')

async function main() {
  await mkdir(vendorDir, { recursive: true })
  await rm(workDir, { recursive: true, force: true })
  await mkdir(workDir, { recursive: true })

  execSync(`git clone ${REPO} repo`, { cwd: workDir, stdio: 'inherit' })
  execSync(`git checkout ${PIN}`, { cwd: join(workDir, 'repo'), stdio: 'inherit' })

  const repo = join(workDir, 'repo')
  execSync('npm ci', { cwd: repo, stdio: 'inherit' })
  execSync('npm run build', { cwd: repo, stdio: 'inherit' })
  const packed = execSync('npm pack --pack-destination ..', { cwd: repo, encoding: 'utf8' }).trim()
  const srcTgz = join(workDir, packed)
  const destTgz = join(vendorDir, TGZ_NAME)
  await rm(destTgz, { force: true })
  const buf = await readFile(srcTgz)
  await writeFile(destTgz, buf)

  const sha = createHash('sha256').update(buf).digest('hex')
  await writeFile(join(vendorDir, 'd3-hypertree.sha256'), `${sha}  ${TGZ_NAME}\n`)

  console.log(`Wrote ${destTgz} sha256=${sha}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})