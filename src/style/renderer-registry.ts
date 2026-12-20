import type { EdgeRenderer, NodeRenderer } from './types.js'

const DEFAULT = 'default'

export class RendererRegistry {
  private readonly nodeRenderers = new Map<string, NodeRenderer>()
  private readonly edgeRenderers = new Map<string, EdgeRenderer>()
  private readonly warned = new Set<string>()

  constructor() {
    // default is implemented by built-in layers; no registration required
  }

  resetWarnings(): void {
    this.warned.clear()
  }

  registerNodeRenderer(name: string, renderer: NodeRenderer): void {
    if (!name || name === DEFAULT) throw new Error('Cannot replace default node renderer name')
    this.nodeRenderers.set(name, renderer)
  }

  unregisterNodeRenderer(name: string): void {
    this.nodeRenderers.delete(name)
  }

  registerEdgeRenderer(name: string, renderer: EdgeRenderer): void {
    if (!name || name === DEFAULT) throw new Error('Cannot replace default edge renderer name')
    this.edgeRenderers.set(name, renderer)
  }

  unregisterEdgeRenderer(name: string): void {
    this.edgeRenderers.delete(name)
  }

  getNodeRenderer(name: string | undefined): {
    name: string
    renderer: NodeRenderer | null
    unknown?: string
  } {
    const n = name && name !== DEFAULT ? name : DEFAULT
    if (n === DEFAULT) return { name: DEFAULT, renderer: null }
    const r = this.nodeRenderers.get(n)
    if (r) return { name: n, renderer: r }
    return { name: DEFAULT, renderer: null, unknown: n }
  }

  getEdgeRenderer(name: string | undefined): { name: string; renderer: EdgeRenderer | null; unknown?: string } {
    const n = name && name !== DEFAULT ? name : DEFAULT
    if (n === DEFAULT) return { name: DEFAULT, renderer: null }
    const r = this.edgeRenderers.get(n)
    if (r) return { name: n, renderer: r }
    return { name: DEFAULT, renderer: null, unknown: n }
  }

  shouldWarnUnknown(key: string): boolean {
    if (this.warned.has(key)) return false
    this.warned.add(key)
    return true
  }

  listNodeRenderers(): string[] {
    return [...this.nodeRenderers.keys()].sort()
  }

  listEdgeRenderers(): string[] {
    return [...this.edgeRenderers.keys()].sort()
  }
}