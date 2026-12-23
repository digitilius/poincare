/**
 * Build Formula 1 gallery graph from F1DB CSV release (CC BY 4.0).
 * Run: node scripts/build-formula-1.mjs
 */
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateRawSync } from 'node:zlib'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const DATA_DIR = join(ROOT, 'public', 'data')
const RETRIEVAL_DATE = new Date().toISOString().slice(0, 10)

const F1DB_URL = 'https://github.com/f1db/f1db/releases/download/v2026.23.0/f1db-csv.zip'
const F1DB_SHA256 =
  '4507ecb6ccdaba59a65432bcf2645bee9473a5d7ee04e70295c420a57a353780'

const LINEAGE_CHAINS = [
  ['tyrrell', 'mercedes'],
  ['stewart', 'red-bull'],
  ['jordan', 'aston-martin'],
  ['toleman', 'alpine'],
  ['minardi', 'racing-bulls'],
]

mkdirSync(DATA_DIR, { recursive: true })

function parseCsv(text) {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim().split('\n')
  if (lines.length === 0) return []
  const headers = parseCsvLine(lines[0])
  const rows = []
  for (let i = 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i])
    const row = {}
    for (let j = 0; j < headers.length; j++) row[headers[j]] = cells[j] ?? ''
    rows.push(row)
  }
  return rows
}

function parseCsvLine(line) {
  const out = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (c === '"') quoted = false
      else cur += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      out.push(cur)
      cur = ''
    } else cur += c
  }
  out.push(cur)
  return out
}

function weaklyConnectedComponents(graph) {
  const ids = new Set(graph.nodes.map((n) => n.id))
  const adj = new Map()
  for (const id of ids) adj.set(id, [])
  for (const e of graph.edges) {
    if (!ids.has(e.source) || !ids.has(e.target)) continue
    adj.get(e.source).push(e.target)
    adj.get(e.target).push(e.source)
  }
  let components = 0
  const seen = new Set()
  for (const id of ids) {
    if (seen.has(id)) continue
    components++
    const stack = [id]
    seen.add(id)
    while (stack.length) {
      const u = stack.pop()
      for (const v of adj.get(u) ?? []) {
        if (!seen.has(v)) {
          seen.add(v)
          stack.push(v)
        }
      }
    }
  }
  return components
}

function hasBecamePath(edges, fromSlug, toSlug) {
  const from = `constructor:${fromSlug}`
  const to = `constructor:${toSlug}`
  const adj = new Map()
  for (const e of edges) {
    if (e.relation !== 'became' || !e.directed) continue
    if (!adj.has(e.source)) adj.set(e.source, [])
    adj.get(e.source).push(e.target)
  }
  const seen = new Set()
  const stack = [from]
  while (stack.length) {
    const u = stack.pop()
    if (u === to) return true
    if (seen.has(u)) continue
    seen.add(u)
    for (const v of adj.get(u) ?? []) stack.push(v)
  }
  return false
}

function isRaceStart(row) {
  const pos = row.positionNumber?.trim()
  if (pos) return true
  const laps = Number(row.laps)
  return Number.isFinite(laps) && laps > 0
}

async function downloadZip() {
  const res = await fetch(F1DB_URL)
  if (!res.ok) throw new Error(`F1DB download failed: ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  const hash = createHash('sha256').update(buf).digest('hex')
  if (hash !== F1DB_SHA256) {
    throw new Error(`F1DB SHA-256 mismatch: expected ${F1DB_SHA256}, got ${hash}`)
  }
  return buf
}

/** Minimal ZIP extractor for stored (deflate) entries only — sufficient for F1DB CSV bundle. */
function extractZip(zipBuf) {
  const files = new Map()
  let offset = 0
  while (offset < zipBuf.length - 4) {
    const sig = zipBuf.readUInt32LE(offset)
    if (sig !== 0x04034b50) break
    const compression = zipBuf.readUInt16LE(offset + 8)
    const compSize = zipBuf.readUInt32LE(offset + 18)
    const nameLen = zipBuf.readUInt16LE(offset + 26)
    const extraLen = zipBuf.readUInt16LE(offset + 28)
    const name = zipBuf.toString('utf8', offset + 30, offset + 30 + nameLen)
    const dataStart = offset + 30 + nameLen + extraLen
    const compData = zipBuf.subarray(dataStart, dataStart + compSize)
    let raw
    if (compression === 0) raw = compData
    else if (compression === 8) {
      try {
        raw = inflateRawSync(compData)
      } catch {
        throw new Error(`Unsupported zip compression for ${name}`)
      }
    } else throw new Error(`Unsupported zip compression method ${compression} for ${name}`)
    files.set(name.split('/').pop(), raw.toString('utf8'))
    offset = dataStart + compSize
  }
  return files
}

function readCsv(files, name) {
  const text = files.get(name)
  if (!text) throw new Error(`Missing ${name} in F1DB zip`)
  return parseCsv(text)
}

export async function buildFormula1Dataset({ zipBuf } = {}) {
  const buf = zipBuf ?? (await downloadZip())
  const files = extractZip(buf)

  const drivers = readCsv(files, 'f1db-drivers.csv')
  const constructors = readCsv(files, 'f1db-constructors.csv')
  const results = readCsv(files, 'f1db-races-race-results.csv')
  const standings = readCsv(files, 'f1db-seasons-driver-standings.csv')
  const chronology = readCsv(files, 'f1db-constructors-chronology.csv')

  const driverById = new Map(drivers.map((d) => [d.id, d]))
  const constructorById = new Map(constructors.map((c) => [c.id, c]))

  const championshipDrivers = new Set(
    standings.filter((s) => s.championshipWon === 'true').map((s) => s.driverId),
  )

  const recentDrivers = new Set()
  for (const r of results) {
    const y = Number(r.year)
    if ((y === 2025 || y === 2026) && r.driverId && isRaceStart(r)) recentDrivers.add(r.driverId)
  }

  const keptDrivers = new Set()
  for (const d of drivers) {
    const starts = Number(d.totalRaceStarts || 0)
    if (starts <= 0) continue
    const wins = Number(d.totalRaceWins || 0)
    const pods = Number(d.totalPodiums || 0)
    const champs = Number(d.totalChampionshipWins || 0)
    if (
      champs >= 1 ||
      championshipDrivers.has(d.id) ||
      wins >= 1 ||
      pods >= 1 ||
      recentDrivers.has(d.id)
    ) {
      keptDrivers.add(d.id)
    }
  }

  const seedConstructors = new Set()
  for (const r of results) {
    if (!keptDrivers.has(r.driverId) || !r.constructorId || !isRaceStart(r)) continue
    seedConstructors.add(r.constructorId)
  }

  const byParent = new Map()
  for (const row of chronology) {
    const p = row.parentConstructorId
    if (!byParent.has(p)) byParent.set(p, [])
    byParent.get(p).push(row)
  }
  for (const rows of byParent.values()) {
    rows.sort((a, b) => Number(a.positionDisplayOrder) - Number(b.positionDisplayOrder))
  }

  const constructorToParents = new Map()
  for (const [parent, rows] of byParent) {
    for (const row of rows) {
      if (!constructorToParents.has(row.constructorId)) constructorToParents.set(row.constructorId, new Set())
      constructorToParents.get(row.constructorId).add(parent)
    }
  }

  const keptConstructors = new Set(seedConstructors)
  const stack = [...seedConstructors]
  while (stack.length) {
    const c = stack.pop()
    for (const parent of constructorToParents.get(c) ?? []) {
      for (const row of byParent.get(parent) ?? []) {
        if (!keptConstructors.has(row.constructorId)) {
          keptConstructors.add(row.constructorId)
          stack.push(row.constructorId)
        }
      }
    }
  }

  const driverYears = new Map()
  const pairYears = new Map()
  const pairWins = new Map()

  for (const r of results) {
    if (!keptDrivers.has(r.driverId) || !r.constructorId || !isRaceStart(r)) continue
  if (!keptConstructors.has(r.constructorId)) continue
    const y = Number(r.year)
    if (!Number.isFinite(y)) continue
    if (!driverYears.has(r.driverId)) driverYears.set(r.driverId, new Set())
    driverYears.get(r.driverId).add(y)
    const key = `${r.driverId}\0${r.constructorId}`
    if (!pairYears.has(key)) pairYears.set(key, new Set())
    pairYears.get(key).add(y)
    if (Number(r.positionNumber) === 1) {
      pairWins.set(key, (pairWins.get(key) ?? 0) + 1)
    }
  }

  const constructorYearBounds = new Map()
  for (const cId of keptConstructors) {
    const years = new Set()
    for (const row of chronology) {
      if (row.constructorId !== cId) continue
      const yf = Number(row.yearFrom)
      const yt = row.yearTo ? Number(row.yearTo) : 2026
      if (Number.isFinite(yf)) {
        for (let y = yf; y <= yt; y++) years.add(y)
      }
    }
    if (years.size === 0) {
      for (const r of results) {
        if (r.constructorId === cId && isRaceStart(r)) years.add(Number(r.year))
      }
    }
    if (years.size > 0) {
      const arr = [...years]
      constructorYearBounds.set(cId, { from: Math.min(...arr), to: Math.max(...arr) })
    }
  }

  const nodes = []

  for (const driverId of [...keptDrivers].sort()) {
    const d = driverById.get(driverId)
    const label = (d?.fullName || d?.name || '').trim()
    if (!label) throw new Error(`Driver ${driverId} has empty label`)
    const years = driverYears.get(driverId) ?? new Set()
    const yearArr = years.size ? [...years] : []
    const yearFrom = yearArr.length ? Math.min(...yearArr) : undefined
    const yearTo = yearArr.length ? Math.max(...yearArr) : undefined
    nodes.push({
      id: `driver:${driverId}`,
      label,
      metadata: {
        type: 'driver',
        yearFrom,
        yearTo,
        championships: Number(d?.totalChampionshipWins || 0),
        wins: Number(d?.totalRaceWins || 0),
      },
    })
  }

  for (const cId of [...keptConstructors].sort()) {
    const c = constructorById.get(cId)
    const label = (c?.fullName || c?.name || '').trim()
    if (!label) throw new Error(`Constructor ${cId} has empty label`)
    const bounds = constructorYearBounds.get(cId)
    nodes.push({
      id: `constructor:${cId}`,
      label,
      metadata: {
        type: 'constructor',
        yearFrom: bounds?.from,
        yearTo: bounds?.to,
        championships: Number(c?.totalChampionshipWins || 0),
        wins: Number(c?.totalRaceWins || 0),
        livery: cId,
      },
    })
  }

  const edges = []

  for (const [key, yearsSet] of pairYears) {
    const [driverId, constructorId] = key.split('\0')
    const years = [...yearsSet].sort((a, b) => a - b)
    const wins = pairWins.get(key) ?? 0
    edges.push({
      id: `drove_for:${driverId}:${constructorId}`,
      source: `driver:${driverId}`,
      target: `constructor:${constructorId}`,
      directed: false,
      relation: 'drove_for',
      metadata: { years, wins },
    })
  }

  const becameIds = new Set()
  for (const rows of byParent.values()) {
    for (let i = 0; i < rows.length - 1; i++) {
      const a = rows[i]
      const b = rows[i + 1]
      if (a.constructorId === b.constructorId) continue
      if (!keptConstructors.has(a.constructorId) || !keptConstructors.has(b.constructorId)) continue
      const year = Number(b.yearFrom)
      const id = `became:${a.constructorId}:${b.constructorId}:${year}`
      if (becameIds.has(id)) continue
      becameIds.add(id)
      edges.push({
        id,
        source: `constructor:${a.constructorId}`,
        target: `constructor:${b.constructorId}`,
        directed: true,
        relation: 'became',
        metadata: { year },
      })
    }
  }

  const graph = { nodes, edges }
  return { graph, keptDrivers, keptConstructors }
}

function assertDataset(graph) {
  const components = weaklyConnectedComponents(graph)
  if (components !== 1) throw new Error(`Expected 1 weakly connected component, got ${components}`)
  if (graph.nodes.length < 350 || graph.nodes.length > 900) {
    throw new Error(`Node count ${graph.nodes.length} outside 350–900`)
  }
  for (const n of graph.nodes) {
    if (!n.label?.trim()) throw new Error(`Empty label on ${n.id}`)
  }
  if (!graph.nodes.some((n) => n.id === 'driver:fernando-alonso')) {
    throw new Error('driver:fernando-alonso missing')
  }
  for (const [from, to] of LINEAGE_CHAINS) {
    if (!hasBecamePath(graph.edges, from, to)) {
      throw new Error(`Lineage chain missing: ${from} → ${to}`)
    }
  }
}

function writeJson(path, data) {
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
}

async function main() {
  console.log('Downloading F1DB…')
  const { graph } = await buildFormula1Dataset()
  assertDataset(graph)

  const graphPath = join(DATA_DIR, 'formula-1.graph.json')
  const json = JSON.stringify(graph, null, 2)
  if (json.length >= 400_000) {
    throw new Error(`Graph JSON too large: ${json.length} bytes (max 400 KB)`)
  }
  writeFileSync(graphPath, `${json}\n`, 'utf8')

  const meta = {
    id: 'formula-1',
    title: 'Formula 1 — Drivers, constructors & lineage',
    sourceName: 'F1DB (Marcel Overdijk and contributors)',
    sourceUrl: 'https://github.com/f1db/f1db',
    license: {
      id: 'CC-BY-4.0',
      name: 'Creative Commons Attribution 4.0 International',
      url: 'https://creativecommons.org/licenses/by/4.0/',
    },
    retrievalDate: RETRIEVAL_DATE,
    nodeCount: graph.nodes.length,
    edgeCount: graph.edges.length,
    initialFocus: 'driver:fernando-alonso',
    sessionRootId: 'driver:fernando-alonso',
    synthetic: false,
    modifiedSliceNotice:
      'This graph is a modified, curated slice of F1DB: notable drivers (champions, winners, podium finishers, or 2025–2026 starters), their teams, and constructor lineage via F1DB chronology. No synthetic entities were invented.',
    attribution:
      'Data derived from F1DB by Marcel Overdijk and contributors (https://github.com/f1db/f1db), licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).',
    initialFocusNote:
      'Fernando Alonso is the default focus for orientation when you open the demo — not a semantic root of the graph. Use search and filters to explore eras and teams.',
    f1dbRelease: 'v2026.23.0',
    f1dbSha256: F1DB_SHA256,
  }

  writeJson(join(DATA_DIR, 'formula-1.meta.json'), meta)

  console.log(
    `formula-1: ${graph.nodes.length} nodes, ${graph.edges.length} edges, ${json.length} bytes, ${componentsLabel(graph)} component`,
  )
  console.log('Wrote formula-1.graph.json and formula-1.meta.json')
}

function componentsLabel(graph) {
  return weaklyConnectedComponents(graph)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})