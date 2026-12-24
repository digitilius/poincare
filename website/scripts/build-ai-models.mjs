/**
 * Build AI Models Universe gallery graph from OpenRouter public models API.
 * Run: node scripts/build-ai-models.mjs
 * Offline: node scripts/build-ai-models.mjs --from-snapshot
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const DATA_DIR = join(ROOT, 'public', 'data')
const SNAP_DIR = join(__dirname, 'snapshots')
const MODELS_URL = 'https://openrouter.ai/api/v1/models'

const VARIANT_SUFFIXES = [':free', ':batch', ':tee', ':extended', ':nitro', ':exacto', ':thinking']
const PROVIDER_MERGE = new Map([
  ['meta-llama', 'meta'],
  ['bytedance-seed', 'bytedance'],
])

mkdirSync(DATA_DIR, { recursive: true })
mkdirSync(SNAP_DIR, { recursive: true })

function providerSlugFromId(id) {
  const slash = id.indexOf('/')
  return slash === -1 ? id : id.slice(0, slash)
}

function modelSlugFromId(id) {
  const slash = id.indexOf('/')
  return slash === -1 ? id : id.slice(slash + 1)
}

function hasVariantSuffix(id) {
  return VARIANT_SUFFIXES.some((s) => id.endsWith(s))
}

function baseIdWithoutSuffix(id) {
  for (const s of VARIANT_SUFFIXES) {
    if (id.endsWith(s)) return id.slice(0, -s.length)
  }
  return id
}

function isAliasOrRouter(id, name) {
  const slug = providerSlugFromId(id)
  if (slug.startsWith('~')) return true
  if (slug === 'openrouter') return true
  const modelPart = modelSlugFromId(id).toLowerCase()
  if (modelPart.endsWith('-latest')) return true
  if (modelPart.includes('router')) return true
  if (/\/(auto|fusion|free)$/i.test(id)) return true
  if (/jev-router/i.test(id) || /jev-router/i.test(name ?? '')) return true
  return false
}

/** Stable key order for canonical snapshot bytes. */
function canonicalModelRow(m) {
  const arch = m.architecture ?? {}
  return {
    id: m.id,
    name: m.name,
    provider: providerSlugFromId(m.id),
    created: m.created ?? null,
    context_length: m.context_length ?? null,
    is_open_weight: Boolean(m.is_open_weight),
    hugging_face_id: m.hugging_face_id ?? null,
    reasoning: m.reasoning ?? null,
    pricing: m.pricing
      ? {
          prompt: m.pricing.prompt ?? null,
          completion: m.pricing.completion ?? null,
        }
      : null,
    knowledge_cutoff: m.knowledge_cutoff ?? null,
    architecture: {
      input_modalities: [...(arch.input_modalities ?? [])].sort(),
      output_modalities: [...(arch.output_modalities ?? [])].sort(),
    },
  }
}

function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v)).join(',')}]`
  const keys = Object.keys(value).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`
}

function assertNoDescription(obj, path = '') {
  if (obj && typeof obj === 'object') {
    if (!Array.isArray(obj) && 'description' in obj) {
      throw new Error(`Forbidden description key at ${path || 'root'}`)
    }
    for (const [k, v] of Object.entries(obj)) {
      assertNoDescription(v, path ? `${path}.${k}` : k)
    }
  }
}

function titleCaseSlug(slug) {
  return slug
    .split(/[-_]+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ')
}

function providerLabelFromName(name, mergedSlug) {
  const colon = name.indexOf(':')
  if (colon > 0) return name.slice(0, colon).trim()
  return titleCaseSlug(mergedSlug)
}

function shortModelLabel(name, providerLabel) {
  let s = name.trim()
  const prefix = `${providerLabel}:`
  if (s.toLowerCase().startsWith(prefix.toLowerCase())) {
    s = s.slice(prefix.length).trim()
  }
  const colon = name.indexOf(':')
  if (colon > 0 && s === name) {
    s = name.slice(colon + 1).trim()
  }
  return s.replace(/\s*\(free\)\s*/gi, '').trim() || name.trim()
}

function modelGraphId(openRouterId) {
  return `model:${openRouterId}`
}

function capabilitiesFor(row) {
  const caps = []
  const inp = row.architecture.input_modalities ?? []
  const out = row.architecture.output_modalities ?? []
  if (row.reasoning != null) caps.push('capability:reasoning')
  if (inp.includes('image') || out.includes('image')) caps.push('capability:vision')
  if (inp.includes('audio') || out.includes('audio')) caps.push('capability:audio')
  if (inp.includes('video') || out.includes('video')) caps.push('capability:video')
  if (Number(row.context_length) >= 1_000_000) caps.push('capability:context-1m')
  return caps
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

function curateModels(rawModels) {
  const byId = new Map(rawModels.map((m) => [m.id, m]))
  const keptIds = new Set(rawModels.map((m) => m.id))

  for (const id of [...keptIds]) {
    if (isAliasOrRouter(id, byId.get(id)?.name)) keptIds.delete(id)
  }

  const baseHas = new Set()
  for (const id of keptIds) {
    if (!hasVariantSuffix(id)) baseHas.add(id)
  }

  for (const id of [...keptIds]) {
    if (!hasVariantSuffix(id)) continue
    const base = baseIdWithoutSuffix(id)
    if (baseHas.has(base)) {
      keptIds.delete(id)
      continue
    }
    if (id.endsWith(':free')) {
      keptIds.delete(id)
      const promoted = base
      const row = { ...byId.get(id), id: promoted }
      let name = row.name ?? promoted
      name = name.replace(/\s*\(free\)\s*/gi, '').trim()
      row.name = name
      byId.set(promoted, row)
      if (!keptIds.has(promoted)) keptIds.add(promoted)
      baseHas.add(promoted)
      continue
    }
    if (id.endsWith(':batch') || id.endsWith(':tee')) {
      keptIds.delete(id)
    }
  }

  const models = [...keptIds].map((id) => byId.get(id)).filter(Boolean)

  const byMergedProvider = new Map()
  for (const m of models) {
    const raw = providerSlugFromId(m.id)
    const merged = PROVIDER_MERGE.get(raw) ?? raw
    if (!byMergedProvider.has(merged)) byMergedProvider.set(merged, [])
    byMergedProvider.get(merged).push(m)
  }

  const capped = []
  for (const [provider, list] of byMergedProvider) {
    const sorted = [...list].sort((a, b) => Number(b.created ?? 0) - Number(a.created ?? 0))
    const keep = new Set(sorted.slice(0, 14).map((m) => m.id))
    const hasModality = (m, mod) => {
      const inp = m.architecture?.input_modalities ?? []
      const out = m.architecture?.output_modalities ?? []
      return inp.includes(mod) || out.includes(mod)
    }
    for (const m of sorted.slice(14)) {
      if (hasModality(m, 'audio') || hasModality(m, 'video')) keep.add(m.id)
    }
    const keptList = [...keep]
      .map((id) => list.find((m) => m.id === id))
      .filter(Boolean)
    if (!keptList.some((m) => capabilitiesFor(m).length > 0)) {
      const bridge = sorted.find((m) => capabilitiesFor(m).length > 0)
      if (bridge) keep.add(bridge.id)
      else continue
    }
    for (const m of list) {
      if (keep.has(m.id)) capped.push({ ...m, _mergedProvider: provider })
    }
  }

  return capped
}

function mergeProviderSlug(id) {
  const raw = providerSlugFromId(id)
  return PROVIDER_MERGE.get(raw) ?? raw
}

export function buildGraphFromCatalog(catalogModels) {
  const curated = curateModels(catalogModels)
  const providerLabels = new Map()

  for (const m of curated) {
    const p = m._mergedProvider ?? mergeProviderSlug(m.id)
    if (!providerLabels.has(p)) {
      providerLabels.set(p, providerLabelFromName(m.name ?? '', p))
    }
  }

  const capabilityDefs = [
    { id: 'capability:reasoning', label: 'Reasoning', meta: { type: 'capability', capability: 'reasoning' } },
    { id: 'capability:vision', label: 'Vision', meta: { type: 'capability', capability: 'vision' } },
    { id: 'capability:audio', label: 'Audio', meta: { type: 'capability', capability: 'audio' } },
    { id: 'capability:video', label: 'Video', meta: { type: 'capability', capability: 'video' } },
    {
      id: 'capability:context-1m',
      label: '1M+ Context',
      meta: { type: 'capability', capability: 'context-1m' },
    },
  ]

  const nodes = []
  const providerIds = new Set()
  for (const [slug, label] of [...providerLabels.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const pid = `provider:${slug}`
    providerIds.add(pid)
    nodes.push({
      id: pid,
      label,
      metadata: { type: 'provider', providerSlug: slug },
    })
  }

  for (const cap of capabilityDefs) {
    nodes.push({ id: cap.id, label: cap.label, metadata: cap.meta })
  }

  const edges = []
  const edgeKeys = new Set()

  for (const m of curated) {
    const provider = m._mergedProvider ?? mergeProviderSlug(m.id)
    const providerLabel = providerLabels.get(provider) ?? titleCaseSlug(provider)
    const label = shortModelLabel(m.name ?? m.id, providerLabel)
    const id = modelGraphId(m.id)
    const meta = {
      type: 'model',
      openRouterId: m.id,
      providerSlug: provider,
      created: m.created ?? undefined,
      contextLength: m.context_length ?? undefined,
      isOpenWeight: Boolean(m.is_open_weight),
      huggingFaceId: m.hugging_face_id ?? undefined,
      knowledgeCutoff: m.knowledge_cutoff ?? undefined,
      inputModalities: m.architecture?.input_modalities ?? [],
      outputModalities: m.architecture?.output_modalities ?? [],
    }
    if (m.reasoning != null) {
      meta.reasoningMandatory = Boolean(m.reasoning.mandatory)
      if (m.reasoning.default_enabled != null) meta.reasoningDefaultEnabled = Boolean(m.reasoning.default_enabled)
    }
    if (m.pricing?.prompt != null || m.pricing?.completion != null) {
      meta.pricingPrompt = m.pricing.prompt ?? undefined
      meta.pricingCompletion = m.pricing.completion ?? undefined
    }
    nodes.push({
      id,
      label,
      metadata: Object.fromEntries(Object.entries(meta).filter(([, v]) => v !== undefined && v !== null)),
    })

    const offKey = `offered_by:${id}:provider:${provider}`
    if (!edgeKeys.has(offKey)) {
      edgeKeys.add(offKey)
      edges.push({
        id: offKey,
        source: id,
        target: `provider:${provider}`,
        directed: false,
        relation: 'offered_by',
      })
    }

    for (const capId of capabilitiesFor(m)) {
      const capEdge = `has_capability:${id}:${capId}`
      if (!edgeKeys.has(capEdge)) {
        edgeKeys.add(capEdge)
        edges.push({
          id: capEdge,
          source: id,
          target: capId,
          directed: false,
          relation: 'has_capability',
        })
      }
    }
  }

  return { nodes, edges, curatedCount: curated.length, providerCount: providerIds.size }
}

function assertDataset(graph, meta, snapshotSha256, snapshotBytes) {
  const components = weaklyConnectedComponents(graph)
  if (components !== 1) throw new Error(`Expected 1 weakly connected component, got ${components}`)
  if (graph.nodes.length < 250 || graph.nodes.length > 380) {
    throw new Error(`Node count ${graph.nodes.length} outside 250–380`)
  }
  for (const n of graph.nodes) {
    if (!n.label?.trim()) throw new Error(`Empty label on ${n.id}`)
  }
  assertNoDescription(graph)
  assertNoDescription(meta)
  assertNoDescription(JSON.parse(snapshotBytes))

  const mustHave = [
    'provider:openai',
    'provider:anthropic',
    'provider:meta',
    'capability:vision',
  ]
  for (const id of mustHave) {
    if (!graph.nodes.some((n) => n.id === id)) throw new Error(`Missing required node ${id}`)
  }
  const anthropicModel = graph.nodes.some(
    (n) => n.metadata?.type === 'model' && String(n.metadata?.openRouterId ?? '').startsWith('anthropic/'),
  )
  const openaiModel = graph.nodes.some(
    (n) => n.metadata?.type === 'model' && String(n.metadata?.openRouterId ?? '').startsWith('openai/'),
  )
  const googleModel = graph.nodes.some(
    (n) =>
      n.metadata?.type === 'model' &&
      /^(google|google-vertex|google-ai-studio)\//.test(String(n.metadata?.openRouterId ?? '')),
  )
  if (!anthropicModel || !openaiModel || !googleModel) {
    throw new Error('Missing required current Anthropic/OpenAI/Google model')
  }

  const hash = createHash('sha256').update(snapshotBytes).digest('hex')
  if (hash !== snapshotSha256) {
    throw new Error(`snapshotSha256 mismatch: meta has ${snapshotSha256}, computed ${hash}`)
  }
}

async function fetchCatalog() {
  const res = await fetch(MODELS_URL)
  if (!res.ok) throw new Error(`OpenRouter fetch failed: ${res.status}`)
  const body = await res.json()
  if (!Array.isArray(body.data)) throw new Error('OpenRouter response missing data[]')
  return body.data
}

function buildCanonicalSnapshot(rawModels) {
  const rows = rawModels
    .map(canonicalModelRow)
    .sort((a, b) => a.id.localeCompare(b.id))
  const bytes = `${stableStringify(rows)}\n`
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  return { rows, bytes, sha256, sourceModelCount: rawModels.length }
}

async function main() {
  const fromSnapshot = process.argv.includes('--from-snapshot')
  const snapPath = join(SNAP_DIR, 'ai-models.catalog.json')
  let rawModels
  let fetchedAt = new Date().toISOString()
  let sourceModelCount

  if (fromSnapshot) {
    const snap = JSON.parse(readFileSync(snapPath, 'utf8'))
    rawModels = snap.models
    fetchedAt = snap.fetchedAt ?? fetchedAt
    sourceModelCount = snap.sourceModelCount ?? rawModels.length
    console.log(`Loaded snapshot (${rawModels.length} models)…`)
  } else {
    console.log('Fetching OpenRouter models…')
    rawModels = await fetchCatalog()
    sourceModelCount = rawModels.length
  }

  const { rows, bytes: snapshotBytes, sha256 } = buildCanonicalSnapshot(rawModels)
  const snapshotDoc = {
    fetchedAt,
    sourceModelCount,
    models: rows,
  }
  const snapOut = `${JSON.stringify(snapshotDoc, null, 2)}\n`
  assertNoDescription(snapshotDoc)

  if (!fromSnapshot) {
    writeFileSync(snapPath, snapOut, 'utf8')
    console.log(`Wrote snapshot sha256=${sha256}`)
  }

  const graph = buildGraphFromCatalog(rows)
  const graphObj = { nodes: graph.nodes, edges: graph.edges }
  const json = JSON.stringify(graphObj, null, 2)
  if (json.length >= 400_000) {
    throw new Error(`Graph JSON too large: ${json.length} bytes (max 400 KB)`)
  }

  const retrievalDate = fetchedAt.slice(0, 10)
  const meta = {
    id: 'ai-models',
    title: 'AI Models Universe — providers, models & capabilities',
    sourceName: 'OpenRouter public models API',
    sourceUrl: MODELS_URL,
    license: {
      id: 'Facts',
      name: 'Factual catalog metadata (no OpenRouter prose)',
      url: 'https://openrouter.ai/docs/api-reference/models/get-models',
    },
    retrievalDate,
    fetchedAt,
    sourceModelCount,
    snapshotSha256: sha256,
    nodeCount: graphObj.nodes.length,
    edgeCount: graphObj.edges.length,
    initialFocus: 'provider:anthropic',
    sessionRootId: 'provider:anthropic',
    synthetic: false,
    modifiedSliceNotice:
      'Curated slice of the OpenRouter public models catalog: routing aliases and billing variants removed; large providers capped by recency with retention for rare audio/video modalities. Provider and capability hubs are derived from factual catalog fields.',
    attribution:
      'Factual model metadata from the OpenRouter public Models API (https://openrouter.ai/api/v1/models). No OpenRouter marketing copy or third-party logos are included.',
    initialFocusNote:
      'Anthropic is the default focus so the first view highlights a major provider cluster with nearby models and capability bridges — not a semantic root. Use search and capability layers to explore cross-provider neighborhoods.',
  }

  assertDataset(graphObj, meta, sha256, snapshotBytes)

  writeFileSync(join(DATA_DIR, 'ai-models.graph.json'), `${json}\n`, 'utf8')
  writeFileSync(join(DATA_DIR, 'ai-models.meta.json'), `${JSON.stringify(meta, null, 2)}\n`, 'utf8')

  console.log(
    `ai-models: ${graphObj.nodes.length} nodes, ${graphObj.edges.length} edges, ${json.length} bytes, 1 component`,
  )
  console.log(`Providers: ${graph.providerCount}, curated models: ${graph.curatedCount}`)
}

const isMain =
  process.argv[1] && fileURLToPath(import.meta.url) === join(process.argv[1].replace(/\\/g, '/'))

if (isMain || process.argv[1]?.endsWith('build-ai-models.mjs')) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}