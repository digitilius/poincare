import type { NodeStyleContext, SemanticZoomLevel, SemanticZoomStyle } from './types.js'

export type SemanticZoomMetric = NonNullable<SemanticZoomStyle['metric']>

export function metricValue(ctx: NodeStyleContext, metric: SemanticZoomMetric): number {
  switch (metric) {
    case 'hyperbolicDistance':
      return ctx.hyperbolicDistance
    case 'screenRadiusPx':
      return ctx.screenRadiusPx
    case 'graphDistance':
      return Number.isFinite(ctx.graphDistance) ? ctx.graphDistance : Infinity
    case 'diskRadius':
    default:
      return ctx.diskRadius
  }
}

/** Per-viewer LOD state with hysteresis (shared map must not cross instances). */
export class SemanticZoomLodState {
  private readonly lodByNode = new Map<string, SemanticZoomLevel>()

  reset(): void {
    this.lodByNode.clear()
  }

  clearNode(id: string): void {
    this.lodByNode.delete(id)
  }

  classify(id: string, config: SemanticZoomStyle, ctx: NodeStyleContext): SemanticZoomLevel {
    if (!config.enabled) return 'detailed'
    const metric = config.metric ?? 'diskRadius'
    const value = metricValue(ctx, metric)
    const detailed = config.detailedThreshold ?? 0.35
    const near = config.nearThreshold ?? 0.72
    const h = Math.max(0, config.hysteresis ?? 0.05)
    const prev = this.lodByNode.get(id) ?? 'peripheral'

    let next: SemanticZoomLevel
    if (prev === 'detailed') {
      if (value < detailed + h) next = 'detailed'
      else if (value < near + h) next = 'near'
      else next = 'peripheral'
    } else if (prev === 'near') {
      if (value < detailed) next = 'detailed'
      else if (value < near + h) next = 'near'
      else next = 'peripheral'
    } else {
      if (value < detailed) next = 'detailed'
      else if (value < near) next = 'near'
      else next = 'peripheral'
    }

    this.lodByNode.set(id, next)
    return next
  }
}