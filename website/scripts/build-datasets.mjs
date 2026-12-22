/**
 * Offline dataset builder for gallery graphs. Commits outputs to public/data/.
 * CI does not call external APIs — run locally when refreshing data.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const DATA_DIR = join(ROOT, 'public', 'data')
const REPO_ROOT = join(ROOT, '..')
const RETRIEVAL_DATE = new Date().toISOString().slice(0, 10)

mkdirSync(DATA_DIR, { recursive: true })

function writeJson(name, obj) {
  const path = join(DATA_DIR, name)
  writeFileSync(path, `${JSON.stringify(obj, null, 2)}\n`, 'utf8')
  return path
}

function convertSpringGraph(raw) {
  return {
    nodes: raw.vertices.map((v) => ({
      id: v.id,
      label: v.label ?? v.id.split('.').pop() ?? v.id,
    })),
    edges: raw.edges.map((e) => ({
      id: e.id,
      source: e.from,
      target: e.to,
      directed: e.directed,
      relation: e.kind,
    })),
  }
}

async function buildSpring() {
  const springDir = join(REPO_ROOT, 'demos', 'spring-spike4', 'public')
  const raw = JSON.parse(readFileSync(join(springDir, 'data.graph.json'), 'utf8'))
  const metaRaw = JSON.parse(readFileSync(join(springDir, 'data.meta.json'), 'utf8'))
  const graph = convertSpringGraph(raw)

  const meta = {
    id: 'code-explorer',
    title: 'Code Explorer — Spring Framework',
    sourceName: 'Spring Framework source (GitHub)',
    sourceUrl: metaRaw.repository,
    repository: metaRaw.repository,
    ref: metaRaw.ref,
    commit: metaRaw.commit,
    license: {
      id: 'Apache-2.0',
      name: 'Apache License 2.0',
      url: 'https://www.apache.org/licenses/LICENSE-2.0',
    },
    copyrightNotice:
      'Spring Framework is copyright VMware, Inc. and contributors. Licensed under the Apache License, Version 2.0.',
    extractionMethod: metaRaw.extractionMethod,
    sessionRootId: metaRaw.sessionTreeRoot,
    retrievalDate: RETRIEVAL_DATE,
    generatedFrom: 'demos/spring-spike4/public/data.graph.json',
    nodeCount: graph.nodes.length,
    edgeCount: graph.edges.length,
    notRuntimeCallGraph:
      'Heuristic class-level dependency graph (imports + capitalized identifiers; not full Java type analysis or a runtime call graph).',
  }

  writeJson('spring-framework.graph.json', graph)
  writeJson('spring-framework.meta.json', meta)
  return { nodes: graph.nodes.length, edges: graph.edges.length }
}

async function ottFetch(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`OTT API ${res.status}: ${await res.text()}`)
  return res.json()
}

function flattenArguson(node, parentOtt, nodes, edges, cladeRoot) {
  const taxon = node.taxon
  if (!taxon?.ott_id) return
  const ottId = taxon.ott_id
  const id = `ott:${ottId}`
  const rank = taxon.rank && taxon.rank !== 'no rank' ? taxon.rank : undefined
  const name = taxon.name || taxon.unique_name || `ott${ottId}`
  if (!nodes.has(id)) {
    nodes.set(id, {
      id,
      label: name,
      metadata: {
        rank,
        ottId,
        clade: cladeRoot,
      },
    })
  }
  if (parentOtt != null) {
    const parentId = `ott:${parentOtt}`
    const edgeId = `${parentId}->${id}`
    edges.set(edgeId, {
      id: edgeId,
      source: parentId,
      target: id,
      directed: false,
      relation: 'contains',
    })
  }
  const children = node.children ?? []
  for (const child of children) {
    flattenArguson(child, ottId, nodes, edges, cladeRoot)
  }
}

const CLADE_FETCH = [
  { key: 'animalia', label: 'Mammalia', ottId: 244265, heightLimit: 6 },
  { key: 'animalia', label: 'Aves', ottId: 81461, heightLimit: 5 },
  { key: 'animalia', label: 'Insecta', ottId: 1062253, heightLimit: 4 },
  { key: 'animalia', label: 'Diptera', ottId: 661378, heightLimit: 4 },
  { key: 'plants', label: 'Poaceae', ottId: 508090, heightLimit: 5 },
  { key: 'plants', label: 'Rosales', ottId: 208031, heightLimit: 5 },
  { key: 'plants', label: 'Magnoliopsida', ottId: 99252, heightLimit: 3 },
  { key: 'fungi', label: 'Fungi', ottId: 352914, heightLimit: 5 },
  { key: 'bacteria', label: 'Bacteria', ottId: 844192, heightLimit: 4 },
  { key: 'archaea', label: 'Archaea', ottId: 996421, heightLimit: 4 },
]

async function buildTreeOfLife() {
  const taxonomyAbout = await ottFetch('https://api.opentreeoflife.org/v3/taxonomy/about', {})
  const nodes = new Map()
  const edges = new Map()

  const rootId = 'ott:life'
  nodes.set(rootId, {
    id: rootId,
    label: 'Life',
    metadata: { rank: 'root', clade: 'root' },
  })

  for (const clade of CLADE_FETCH) {
    const payload = await ottFetch('https://api.opentreeoflife.org/v3/tree_of_life/subtree', {
      ott_id: clade.ottId,
      format: 'arguson',
      height_limit: clade.heightLimit,
    })
    const root = payload.arguson
    if (!root?.taxon?.ott_id) {
      console.warn('Skipping empty subtree for', clade.label)
      continue
    }
    const cladeRootOtt = root.taxon.ott_id
    const cladeNodeId = `ott:${cladeRootOtt}`
    const bridgeEdge = `${rootId}->${cladeNodeId}`
    if (!edges.has(bridgeEdge)) {
      edges.set(bridgeEdge, {
        id: bridgeEdge,
        source: rootId,
        target: cladeNodeId,
        directed: false,
        relation: 'contains',
      })
    }
    flattenArguson(root, null, nodes, edges, clade.key)
  }

  const graph = {
    nodes: [...nodes.values()],
    edges: [...edges.values()],
  }

  let count = graph.nodes.length
  if (count > 2200) {
    const keep = new Set(graph.nodes.filter((n) => n.id === rootId || n.metadata?.rank !== 'species').map((n) => n.id))
    for (const n of graph.nodes) {
      if (keep.has(n.id)) continue
      if (n.metadata?.rank === 'genus' || n.metadata?.rank === 'family') keep.add(n.id)
    }
    graph.edges = graph.edges.filter((e) => keep.has(e.source) && keep.has(e.target))
    graph.nodes = graph.nodes.filter((n) => keep.has(n.id))
    count = graph.nodes.length
  }

  const meta = {
    id: 'tree-of-life',
    title: 'Tree of Life',
    sourceName: 'Open Tree of Life',
    sourceUrl: 'https://tree.opentreeoflife.org',
    license: {
      id: 'CC0-1.0',
      name: 'CC0 1.0 Universal',
      url: 'https://creativecommons.org/publicdomain/zero/1.0/',
    },
    citation:
      'Open Tree of Life project. Synthetic tree and Open Tree Taxonomy. https://tree.opentreeoflife.org',
    taxonomyVersion: taxonomyAbout.version,
    taxonomySource: taxonomyAbout.source,
    synthesisId: 'Open Tree of Life synthetic tree (via v3/tree_of_life/subtree)',
    retrievalDate: RETRIEVAL_DATE,
    cladesQueried: CLADE_FETCH.map((c) => ({ label: c.label, ottId: c.ottId, heightLimit: c.heightLimit })),
    nodeCount: graph.nodes.length,
    edgeCount: graph.edges.length,
    notLibraryFixture:
      'This gallery dataset is a real Open Tree of Life taxonomy slice (~800–2000 nodes). It is not the library’s 23-node fixtures/tree-of-life.json toy graph.',
    sessionRootId: rootId,
    initialFocus: rootId,
  }

  writeJson('tree-of-life.graph.json', graph)
  writeJson('tree-of-life.meta.json', meta)
  return { nodes: graph.nodes.length, edges: graph.edges.length }
}

const MOVIE_SPARQL = `
SELECT DISTINCT ?film ?filmLabel ?director ?directorLabel ?actor ?actorLabel ?year WHERE {
  VALUES ?film {
    wd:Q17738 wd:Q47703 wd:Q25188 wd:Q16869 wd:Q193000 wd:Q91526 wd:Q105531 wd:Q215342 wd:Q19089 wd:Q127367
    wd:Q190430 wd:Q103569 wd:Q2483216 wd:Q16537 wd:Q103474 wd:Q153691 wd:Q188447 wd:Q1640319 wd:Q202548 wd:Q101026
    wd:Q184843 wd:Q106334 wd:Q132351 wd:Q208052 wd:Q42775 wd:Q174901 wd:Q189808 wd:Q132386 wd:Q183066 wd:Q32404
    wd:Q172011 wd:Q184768 wd:Q189600 wd:Q200797 wd:Q155653 wd:Q462960 wd:Q104123 wd:Q184843 wd:Q62730 wd:Q185041
    wd:Q213081 wd:Q192724 wd:Q504181 wd:Q184091 wd:Q154251 wd:Q184768 wd:Q155065 wd:Q192724 wd:Q220741 wd:Q152838
    wd:Q221622 wd:Q191838 wd:Q214690 wd:Q151904 wd:Q290467 wd:Q181540 wd:Q132351 wd:Q184091 wd:Q184032 wd:Q244320
    wd:Q183066 wd:Q153591 wd:Q178964 wd:Q189600 wd:Q221622 wd:Q133654 wd:Q220741 wd:Q332255 wd:Q203699 wd:Q459690
    wd:Q223507 wd:Q25588 wd:Q189600 wd:Q189447 wd:Q132351 wd:Q192724 wd:Q214007 wd:Q207856 wd:Q152838 wd:Q2483216
    wd:Q165325 wd:Q181631 wd:Q23631 wd:Q103569 wd:Q189447 wd:Q223507 wd:Q189600 wd:Q184843 wd:Q16869 wd:Q183066
    wd:Q62200 wd:Q42775 wd:Q184768 wd:Q190430 wd:Q103474 wd:Q215342 wd:Q47703 wd:Q25188 wd:Q17738 wd:Q106334
    wd:Q16869 wd:Q19089 wd:Q91526 wd:Q193000 wd:Q105531 wd:Q127367 wd:Q16537 wd:Q153691 wd:Q188447 wd:Q202548
    wd:Q101026 wd:Q132386 wd:Q132351 wd:Q208052 wd:Q174901 wd:Q189808 wd:Q32404 wd:Q172011 wd:Q200797 wd:Q155653
    wd:Q462960 wd:Q104123 wd:Q62730 wd:Q185041 wd:Q213081 wd:Q504181 wd:Q184091 wd:Q154251 wd:Q155065 wd:Q191838
    wd:Q214690 wd:Q151904 wd:Q290467 wd:Q181540 wd:Q184032 wd:Q244320 wd:Q153591 wd:Q178964 wd:Q133654 wd:Q332255
    wd:Q203699 wd:Q459690 wd:Q25588 wd:Q214007 wd:Q207856 wd:Q165325 wd:Q181631 wd:Q23631 wd:Q62200
  }
  ?film wdt:P31 wd:Q11424 .
  ?film wdt:P57 ?director .
  ?film wdt:P161 ?actor .
  OPTIONAL {
    ?film wdt:P577 ?date .
    BIND(YEAR(?date) AS ?year)
  }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
`.trim()

function qid(uri) {
  const m = /Q\d+$/.exec(uri)
  return m ? m[0] : uri
}

async function buildMovieUniverse() {
  const url = new URL('https://query.wikidata.org/sparql')
  url.searchParams.set('format', 'json')
  url.searchParams.set('query', MOVIE_SPARQL)

  const res = await fetch(url, {
    headers: {
      Accept: 'application/sparql-results+json',
      'User-Agent': 'DigitiliusPoincareWebsite/1.0 (https://poincare.digitilius.online; dataset build)',
    },
  })
  if (!res.ok) throw new Error(`Wikidata SPARQL ${res.status}`)
  const data = await res.json()
  const bindings = data.results?.bindings ?? []

  const films = new Map()
  const people = new Map()
  const edges = []
  const edgeKeys = new Set()

  for (const row of bindings) {
    const filmQ = qid(row.film.value)
    const filmId = `movie:${filmQ}`
    const year = row.year ? Number(row.year.value) : undefined
  const filmLabel = row.filmLabel?.value ?? filmQ
    if (!films.has(filmId)) {
      films.set(filmId, {
        id: filmId,
        label: filmLabel,
        metadata: { type: 'movie', year },
      })
    }

    const directorQ = qid(row.director.value)
    const directorId = `person:${directorQ}`
    const directorLabel = row.directorLabel?.value ?? directorQ
    if (!people.has(directorId)) {
      people.set(directorId, {
        id: directorId,
        label: directorLabel,
        metadata: { type: 'director', roles: ['director'] },
      })
    } else {
      const p = people.get(directorId)
      const roles = new Set(p.metadata.roles ?? [])
      roles.add('director')
      if (roles.has('actor')) p.metadata.type = 'actor'
      else p.metadata.type = 'director'
      p.metadata.roles = [...roles]
    }

    const actorQ = qid(row.actor.value)
    const actorId = `person:${actorQ}`
    const actorLabel = row.actorLabel?.value ?? actorQ
    if (!people.has(actorId)) {
      people.set(actorId, {
        id: actorId,
        label: actorLabel,
        metadata: { type: 'actor', roles: ['actor'] },
      })
    } else {
      const p = people.get(actorId)
      const roles = new Set(p.metadata.roles ?? [])
      roles.add('actor')
      if (roles.has('director')) p.metadata.type = 'director'
      else p.metadata.type = 'actor'
      p.metadata.roles = [...roles]
    }

    const de = `directed:${directorId}->${filmId}`
    if (!edgeKeys.has(de)) {
      edgeKeys.add(de)
      edges.push({
        id: de,
        source: directorId,
        target: filmId,
        directed: true,
        relation: 'directed',
      })
    }
    const ae = `acted:${actorId}->${filmId}`
    if (!edgeKeys.has(ae)) {
      edgeKeys.add(ae)
      edges.push({
        id: ae,
        source: actorId,
        target: filmId,
        directed: true,
        relation: 'acted_in',
      })
    }
  }

  let filmIds = [...films.keys()]
  if (filmIds.length > 130) {
    filmIds = filmIds.slice(0, 130)
  }

  const keepNodes = new Set(filmIds)
  for (const e of edges) {
    if (keepNodes.has(e.target)) {
      keepNodes.add(e.source)
    }
  }

  const graph = {
    nodes: [...films.values(), ...people.values()].filter((n) => keepNodes.has(n.id)),
    edges: edges.filter((e) => keepNodes.has(e.source) && keepNodes.has(e.target)),
  }

  const initialMovie = filmIds.includes('movie:Q17738') ? 'movie:Q17738' : filmIds[0]
  const initialLabel = films.get(initialMovie)?.label ?? initialMovie

  const meta = {
    id: 'movie-universe',
    title: 'Movie Universe',
    sourceName: 'Wikidata',
    sourceUrl: 'https://www.wikidata.org',
    license: {
      id: 'CC0-1.0',
      name: 'CC0 1.0 (Wikidata structured data)',
      url: 'https://creativecommons.org/publicdomain/zero/1.0/',
    },
    credit: 'Data from Wikidata, accessible under CC0 where applicable.',
    sparqlQuery: MOVIE_SPARQL,
    retrievalDate: RETRIEVAL_DATE,
    nodeCount: graph.nodes.length,
    edgeCount: graph.edges.length,
    movieCount: graph.nodes.filter((n) => n.metadata?.type === 'movie').length,
    personCount: graph.nodes.filter((n) => n.metadata?.type !== 'movie').length,
    initialFocus: initialMovie,
    initialFocusNote: `Viewing starts at “${initialLabel}” (${initialMovie}) for orientation — not a semantic root of the cast graph.`,
    restrictToSessionComponent: true,
    synthetic: false,
  }

  writeJson('movie-universe.graph.json', graph)
  writeJson('movie-universe.meta.json', meta)
  return { nodes: graph.nodes.length, edges: graph.edges.length }
}

async function main() {
  const only = process.argv.slice(2)
  const run = (name, fn) => (only.length === 0 || only.includes(name) ? fn() : Promise.resolve(null))

  console.log('Building gallery datasets…')
  const spring = await run('spring', buildSpring)
  if (spring) console.log(`Spring: ${spring.nodes} nodes, ${spring.edges} edges`)
  const tol = await run('tree', buildTreeOfLife)
  if (tol) console.log(`Tree of Life: ${tol.nodes} nodes, ${tol.edges} edges`)
  const movie = await run('movie', buildMovieUniverse)
  if (movie) console.log(`Movie Universe: ${movie.nodes} nodes, ${movie.edges} edges`)
  console.log('Done.')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})