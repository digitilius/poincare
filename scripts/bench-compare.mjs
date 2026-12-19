#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildPersistentSpanningTree, indexGraph } from '../dist/poincare.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const fixture = JSON.parse(readFileSync(join(root, 'demos/concept-graph/graph.json'), 'utf8'))
const g = indexGraph(fixture)
const rootId = fixture.nodes[0].id

const t0 = performance.now()
const tree = buildPersistentSpanningTree(g, rootId)
const ms = performance.now() - t0

console.log(
  JSON.stringify({
    fixture: 'concept-graph',
    nodes: fixture.nodes.length,
    edges: fixture.edges.length,
    treeVertices: tree.vertexIds.length,
    spanningMs: Math.round(ms * 100) / 100,
  }),
)